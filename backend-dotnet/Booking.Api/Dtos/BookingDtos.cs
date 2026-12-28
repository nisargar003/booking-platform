using System.ComponentModel.DataAnnotations;
using System.Linq.Expressions;
using Booking.Api.Models;

namespace Booking.Api.Dtos;

public record CreateBookingRequest([Required] Guid? ProviderId, [Required] DateTimeOffset? StartAt);

public class BookingListQuery : PageQuery
{
    [RegularExpression("^(confirmed|cancelled)$")] public string? Status { get; set; }
    public DateTimeOffset? From { get; set; }
    public DateTimeOffset? To { get; set; }
}

public record BookingDto(
    Guid Id, Guid ProviderId, string ProviderName, Guid CustomerId, string CustomerName,
    DateTimeOffset StartAt, DateTimeOffset EndAt, string Status,
    DateTimeOffset CreatedAt, DateTimeOffset? CancelledAt)
{
    public static readonly Expression<Func<Appointment, BookingDto>> Projection = b =>
        new BookingDto(b.Id, b.ProviderId, b.Provider!.BusinessName, b.CustomerId, b.Customer!.FullName,
            b.StartAt, b.EndAt, b.Status, b.CreatedAt, b.CancelledAt);
}
