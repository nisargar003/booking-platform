using Booking.Api.Models;

namespace Booking.Api.Services;

public static class SlotService
{
    public static List<DateTimeOffset> Generate(DateOnly date,
        IEnumerable<AvailabilityRule> rules, int minutes, string timeZone)
    {
        var tz = TimeZoneInfo.FindSystemTimeZoneById(timeZone);
        var length = TimeSpan.FromMinutes(minutes);
        var slots = new List<DateTimeOffset>();

        foreach (var rule in rules.Where(r => r.DayOfWeek == date.DayOfWeek))
            for (var t = rule.StartTime.ToTimeSpan(); t + length <= rule.EndTime.ToTimeSpan(); t += length)
            {
                var local = date.ToDateTime(TimeOnly.FromTimeSpan(t));
                if (tz.IsInvalidTime(local)) continue; // skipped by DST
                slots.Add(new DateTimeOffset(TimeZoneInfo.ConvertTimeToUtc(local, tz), TimeSpan.Zero));
            }

        return slots.Order().ToList();
    }
}