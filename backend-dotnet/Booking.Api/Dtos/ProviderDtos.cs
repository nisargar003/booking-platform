using System.ComponentModel.DataAnnotations;
using System.Linq.Expressions;
using Booking.Api.Models;

namespace Booking.Api.Dtos;

public record CreateProviderRequest(
    [Required, MaxLength(120)] string BusinessName,
    [MaxLength(1000)] string? Description,
    [Required] string TimeZone,
    [Range(5, 480)] int SlotDurationMinutes = 30);

public record UpdateProviderRequest(
    [Required, MaxLength(120)] string BusinessName,
    [MaxLength(1000)] string? Description,
    [Required] string TimeZone,
    [Required, Range(5, 480)] int? SlotDurationMinutes);

public class ProviderListQuery : PageQuery
{
    [MaxLength(100)] public string? Search { get; set; }
}

public record ProviderDto(
    Guid Id, string BusinessName, string? Description, string TimeZone, int SlotDurationMinutes)
{
    public static readonly Expression<Func<Provider, ProviderDto>> Projection = p =>
        new ProviderDto(p.Id, p.BusinessName, p.Description, p.TimeZone, p.SlotDurationMinutes);
}

/// <summary>Times are "HH:mm" in the provider's local time; day 0 is Sunday.</summary>
public record AvailabilityRuleDto(
    [Required, Range(0, 6)] int? DayOfWeek,
    [Required, RegularExpression(AvailabilityRuleDto.TimePattern)] string StartTime,
    [Required, RegularExpression(AvailabilityRuleDto.TimePattern)] string EndTime)
{
    public const string TimePattern = "^([01][0-9]|2[0-3]):[0-5][0-9]$";
}

public record SlotDto(DateTimeOffset StartAt, DateTimeOffset EndAt, bool Available);
