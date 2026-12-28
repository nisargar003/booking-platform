namespace Booking.Api.Models;

public class Provider
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public required string BusinessName { get; set; }
    public string? Description { get; set; }
    public required string TimeZone { get; set; }
    public int SlotDurationMinutes { get; set; } = 30;
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}