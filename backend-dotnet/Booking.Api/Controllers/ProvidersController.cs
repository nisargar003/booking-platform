using System.ComponentModel.DataAnnotations;
using System.Globalization;
using Booking.Api.Data;
using Booking.Api.Dtos;
using Booking.Api.Models;
using Booking.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ModelBinding;
using Microsoft.EntityFrameworkCore;

namespace Booking.Api.Controllers;

[ApiController]
[Route("api/providers")]
public class ProvidersController(AppDbContext db) : ControllerBase
{
    private const int MaxSlotRangeDays = 31;

    [HttpGet]
    public async Task<IActionResult> List([FromQuery] ProviderListQuery query)
    {
        var providers = db.Providers.AsQueryable();
        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            // Escape LIKE wildcards so they match literally.
            var term = query.Search.Trim().Replace(@"\", @"\\").Replace("%", @"\%").Replace("_", @"\_");
            providers = providers.Where(p => EF.Functions.ILike(p.BusinessName, $"%{term}%", @"\"));
        }

        return Ok(await providers
            .OrderBy(p => p.BusinessName).ThenBy(p => p.Id)
            .Select(ProviderDto.Projection)
            .ToPageAsync(query));
    }

    [Authorize(Roles = "provider")]
    [HttpPost]
    public async Task<IActionResult> Create(CreateProviderRequest req)
    {
        if (!IsIanaTimeZone(req.TimeZone)) return InvalidTimeZone();

        var userId = User.UserId();
        if (await db.Providers.AnyAsync(p => p.UserId == userId))
            return ProfileExists();

        var provider = new Provider
        {
            UserId = userId,
            BusinessName = req.BusinessName.Trim(),
            Description = req.Description,
            TimeZone = req.TimeZone,
            SlotDurationMinutes = req.SlotDurationMinutes
        };
        db.Providers.Add(provider);

        try
        {
            await db.SaveChangesAsync();
        }
        catch (DbUpdateException e) when (e.IsUniqueViolation())
        {
            return ProfileExists();
        }

        return CreatedAtAction(nameof(Get), new { providerId = provider.Id }, await FindDto(provider.Id));
    }

    [Authorize(Roles = "provider")]
    [HttpGet("me")]
    public async Task<IActionResult> GetMine()
    {
        var userId = User.UserId();
        var provider = await db.Providers.Where(p => p.UserId == userId)
            .Select(ProviderDto.Projection).SingleOrDefaultAsync();
        return provider is null ? NotFound() : Ok(provider);
    }

    [HttpGet("{providerId:guid}")]
    public async Task<IActionResult> Get(Guid providerId) =>
        await FindDto(providerId) is { } provider ? Ok(provider) : NotFound();

    [Authorize(Roles = "provider")]
    [HttpPut("{providerId:guid}")]
    public async Task<IActionResult> Update(Guid providerId, UpdateProviderRequest req)
    {
        if (!IsIanaTimeZone(req.TimeZone)) return InvalidTimeZone();

        var provider = await db.Providers.FindAsync(providerId);
        if (provider is null) return NotFound();
        if (provider.UserId != User.UserId()) return Forbid();

        provider.BusinessName = req.BusinessName.Trim();
        provider.Description = req.Description;
        provider.TimeZone = req.TimeZone;
        provider.SlotDurationMinutes = req.SlotDurationMinutes!.Value;
        await db.SaveChangesAsync();

        return Ok(await FindDto(providerId));
    }

    [HttpGet("{providerId:guid}/availability")]
    public async Task<IActionResult> GetAvailability(Guid providerId)
    {
        if (!await db.Providers.AnyAsync(p => p.Id == providerId)) return NotFound();

        var rules = await db.AvailabilityRules.Where(a => a.ProviderId == providerId).ToListAsync();
        return Ok(ToDtos(rules));
    }

    [Authorize(Roles = "provider")]
    [HttpPut("{providerId:guid}/availability")]
    public async Task<IActionResult> ReplaceAvailability(
        Guid providerId, [MaxLength(50)] List<AvailabilityRuleDto?> rules)
    {
        if (rules.Contains(null))
            return Problem("Rules must not be null.", statusCode: 400);

        var provider = await db.Providers.FindAsync(providerId);
        if (provider is null) return NotFound();
        if (provider.UserId != User.UserId()) return Forbid();

        var replacement = rules.Select(r => new AvailabilityRule
        {
            ProviderId = providerId,
            DayOfWeek = (DayOfWeek)r!.DayOfWeek!.Value,
            StartTime = ParseTime(r.StartTime),
            EndTime = ParseTime(r.EndTime)
        }).ToList();

        if (replacement.Any(r => r.EndTime <= r.StartTime))
            return Problem("Each rule's endTime must be after its startTime.", statusCode: 400);

        var overlap = replacement.GroupBy(r => r.DayOfWeek).Any(g =>
        {
            var day = g.OrderBy(r => r.StartTime).ToList();
            return day.Zip(day.Skip(1)).Any(p => p.Second.StartTime < p.First.EndTime);
        });
        if (overlap)
            return Problem("Rules on the same day must not overlap.", statusCode: 400);

        await using var tx = await db.Database.BeginTransactionAsync();
        await db.LockProviderAsync(providerId);
        await db.AvailabilityRules.Where(a => a.ProviderId == providerId).ExecuteDeleteAsync();
        db.AvailabilityRules.AddRange(replacement);
        await db.SaveChangesAsync();
        await tx.CommitAsync();

        return Ok(ToDtos(replacement));
    }

    [HttpGet("{providerId:guid}/slots")]
    public async Task<IActionResult> Slots(
        Guid providerId, [FromQuery, BindRequired] DateOnly from, [FromQuery, BindRequired] DateOnly to)
    {
        if (to < from)
            return Problem("'to' must not be before 'from'.", statusCode: 400);
        if (to.DayNumber - from.DayNumber + 1 > MaxSlotRangeDays)
            return Problem($"The date range must be at most {MaxSlotRangeDays} days.", statusCode: 400);

        var provider = await db.Providers.FindAsync(providerId);
        if (provider is null) return NotFound();

        var rules = await db.AvailabilityRules.Where(a => a.ProviderId == providerId).ToListAsync();
        var starts = Enumerable.Range(0, to.DayNumber - from.DayNumber + 1)
            .SelectMany(i => SlotService.Generate(
                from.AddDays(i), rules, provider.SlotDurationMinutes, provider.TimeZone))
            .ToList();
        if (starts.Count == 0) return Ok(Array.Empty<SlotDto>());

        var length = TimeSpan.FromMinutes(provider.SlotDurationMinutes);
        var rangeStart = starts[0];
        var rangeEnd = starts[^1] + length;
        var booked = await db.Appointments
            .Where(b => b.ProviderId == providerId && b.Status == "confirmed"
                && b.StartAt < rangeEnd && b.EndAt > rangeStart)
            .Select(b => new { b.StartAt, b.EndAt })
            .ToListAsync();

        // Compare by overlap, not start time: bookings made under older hours may not line up.
        var now = DateTimeOffset.UtcNow;
        return Ok(starts.Select(s => new SlotDto(s, s + length,
            s > now && !booked.Any(b => b.StartAt < s + length && b.EndAt > s))));
    }

    private Task<ProviderDto?> FindDto(Guid id) =>
        db.Providers.Where(p => p.Id == id).Select(ProviderDto.Projection).SingleOrDefaultAsync();

    private ObjectResult ProfileExists() =>
        Problem("You already have a provider profile.", statusCode: 409);

    // Windows also resolves its own zone names, which the spec does not allow.
    private static bool IsIanaTimeZone(string id) =>
        TimeZoneInfo.TryFindSystemTimeZoneById(id, out var tz) && tz.HasIanaId;

    private ActionResult InvalidTimeZone()
    {
        ModelState.AddModelError(nameof(CreateProviderRequest.TimeZone),
            "Must be an IANA time zone name, e.g. Asia/Kolkata.");
        return ValidationProblem();
    }

    private static TimeOnly ParseTime(string value) =>
        TimeOnly.ParseExact(value, "HH:mm", CultureInfo.InvariantCulture);

    private static IEnumerable<AvailabilityRuleDto> ToDtos(IEnumerable<AvailabilityRule> rules) => rules
        .OrderBy(r => r.DayOfWeek).ThenBy(r => r.StartTime)
        .Select(r => new AvailabilityRuleDto(
            (int)r.DayOfWeek,
            r.StartTime.ToString("HH:mm", CultureInfo.InvariantCulture),
            r.EndTime.ToString("HH:mm", CultureInfo.InvariantCulture)));
}
