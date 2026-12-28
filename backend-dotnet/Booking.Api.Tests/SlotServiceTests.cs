using Booking.Api.Models;
using Booking.Api.Services;

namespace Booking.Api.Tests;

public class SlotServiceTests
{
    private static AvailabilityRule Rule(DayOfWeek day, string start, string end) => new()
    {
        DayOfWeek = day, StartTime = TimeOnly.Parse(start), EndTime = TimeOnly.Parse(end)
    };

    private static DateTimeOffset Utc(string value) => DateTimeOffset.Parse(value + "Z");

    [Fact]
    public void Converts_local_times_to_utc()
    {
        var slots = SlotService.Generate(new DateOnly(2027, 1, 4),
            [Rule(DayOfWeek.Monday, "09:00", "10:00")], 30, "Asia/Kolkata");

        Assert.Equal([Utc("2027-01-04T03:30"), Utc("2027-01-04T04:00")], slots);
    }

    [Fact]
    public void Leaves_out_a_slot_that_would_run_past_the_end()
    {
        var slots = SlotService.Generate(new DateOnly(2027, 1, 4),
            [Rule(DayOfWeek.Monday, "09:00", "10:15")], 30, "UTC");

        Assert.Equal(2, slots.Count);
    }

    [Fact]
    public void Ignores_rules_for_other_days() =>
        Assert.Empty(SlotService.Generate(new DateOnly(2027, 1, 4),
            [Rule(DayOfWeek.Tuesday, "09:00", "10:00")], 30, "UTC"));

    [Fact]
    public void Skips_times_that_do_not_exist_when_clocks_go_forward()
    {
        // New York jumps from 02:00 to 03:00 on 14 March 2027.
        var slots = SlotService.Generate(new DateOnly(2027, 3, 14),
            [Rule(DayOfWeek.Sunday, "01:00", "04:00")], 60, "America/New_York");

        Assert.Equal([Utc("2027-03-14T06:00"), Utc("2027-03-14T07:00")], slots);
    }
}
