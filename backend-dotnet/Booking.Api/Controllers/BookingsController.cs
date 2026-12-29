using Booking.Api.Data;
using Booking.Api.Dtos;
using Booking.Api.Models;
using Booking.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Booking.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/bookings")]
public class BookingsController(AppDbContext db) : ControllerBase
{
    [Authorize(Roles = "customer")]
    [HttpPost]
    public async Task<IActionResult> Create(CreateBookingRequest req)
    {
        var providerId = req.ProviderId!.Value;
        var startAt = req.StartAt!.Value.ToUniversalTime();

        // The lock makes the overlap check safe when two customers book at once.
        await using var tx = await db.Database.BeginTransactionAsync();
        await db.LockProviderAsync(providerId);

        var provider = await db.Providers.FindAsync(providerId);
        if (provider is null) return NotFound();

        if (startAt <= DateTimeOffset.UtcNow)
            return Problem("startAt must be in the future.", statusCode: 400);

        var tz = TimeZoneInfo.FindSystemTimeZoneById(provider.TimeZone);
        var localDate = DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(startAt, tz).DateTime);
        var rules = await db.AvailabilityRules.Where(a => a.ProviderId == providerId).ToListAsync();
        if (!SlotService.Generate(localDate, rules, provider.SlotDurationMinutes, provider.TimeZone).Contains(startAt))
            return Problem("startAt does not match one of the provider's slots.", statusCode: 400);

        var endAt = startAt.AddMinutes(provider.SlotDurationMinutes);
        if (await db.Appointments.AnyAsync(b => b.ProviderId == providerId && b.Status == "confirmed"
                && b.StartAt < endAt && b.EndAt > startAt))
            return SlotTaken();

        var booking = new Appointment
        {
            ProviderId = providerId,
            CustomerId = User.UserId(),
            StartAt = startAt,
            EndAt = endAt
        };
        db.Appointments.Add(booking);

        try
        {
            await db.SaveChangesAsync();
            await tx.CommitAsync();
        }
        catch (DbUpdateException e) when (e.IsUniqueViolation())
        {
            return SlotTaken();
        }

        return CreatedAtAction(nameof(Get), new { bookingId = booking.Id }, await FindDto(booking.Id));
    }

    [HttpGet]
    public async Task<IActionResult> List([FromQuery] BookingListQuery query)
    {
        var userId = User.UserId();
        var bookings = User.IsInRole("provider")
            ? db.Appointments.Where(b => b.Provider!.UserId == userId)
            : db.Appointments.Where(b => b.CustomerId == userId);

        if (query.Status is { } status)
            bookings = bookings.Where(b => b.Status == status);
        if (query.From?.ToUniversalTime() is { } from)
            bookings = bookings.Where(b => b.StartAt >= from);
        if (query.To?.ToUniversalTime() is { } to)
            bookings = bookings.Where(b => b.StartAt < to);

        return Ok(await bookings
            .OrderBy(b => b.StartAt).ThenBy(b => b.Id)
            .Select(BookingDto.Projection)
            .ToPageAsync(query));
    }

    [HttpGet("{bookingId:guid}")]
    public async Task<IActionResult> Get(Guid bookingId) =>
        await CheckAccess(bookingId) ?? Ok(await FindDto(bookingId));

    [HttpPost("{bookingId:guid}/cancel")]
    public async Task<IActionResult> Cancel(Guid bookingId)
    {
        if (await CheckAccess(bookingId) is { } denied) return denied;

        // Filtering here, not beforehand, means only one of two simultaneous cancels succeeds.
        var now = DateTimeOffset.UtcNow;
        var changed = await db.Appointments
            .Where(b => b.Id == bookingId && b.Status == "confirmed" && b.StartAt > now)
            .ExecuteUpdateAsync(s => s
                .SetProperty(b => b.Status, "cancelled")
                .SetProperty(b => b.CancelledAt, now));

        var booking = await FindDto(bookingId);
        if (changed > 0) return Ok(booking);

        return Problem(
            booking!.Status == "cancelled"
                ? "Booking is already cancelled."
                : "A booking that has already started can't be cancelled.",
            statusCode: 409);
    }

    /// <summary>Null when the user is the booking's customer or provider, otherwise the error.</summary>
    private async Task<IActionResult?> CheckAccess(Guid bookingId)
    {
        var userId = User.UserId();
        var parties = await db.Appointments.Where(b => b.Id == bookingId)
            .Select(b => new { b.CustomerId, ProviderUserId = b.Provider!.UserId })
            .SingleOrDefaultAsync();

        if (parties is null) return NotFound();
        return parties.CustomerId == userId || parties.ProviderUserId == userId ? null : Forbid();
    }

    private Task<BookingDto?> FindDto(Guid id) =>
        db.Appointments.Where(b => b.Id == id).Select(BookingDto.Projection).SingleOrDefaultAsync();

    private ObjectResult SlotTaken() => Problem("Slot is already booked.", statusCode: 409);
}
