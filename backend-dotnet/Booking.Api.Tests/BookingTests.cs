using System.Net;
using System.Net.Http.Json;
using Booking.Api.Data;
using Booking.Api.Dtos;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Booking.Api.Tests;

[Collection("api")]
public class BookingTests(ApiFixture api)
{
    private static readonly DateOnly Day = DateOnly.FromDateTime(DateTime.UtcNow).AddDays(7);

    private async Task<SlotDto[]> Slots(Guid providerId) =>
        await (await api.CreateClient().GetAsync(
                $"/api/providers/{providerId}/slots?from={Day:yyyy-MM-dd}&to={Day:yyyy-MM-dd}"))
            .Read<SlotDto[]>(HttpStatusCode.OK);

    private static Task<HttpResponseMessage> Book(HttpClient client, Guid providerId, DateTimeOffset startAt) =>
        client.PostAsJsonAsync("/api/bookings", new { providerId, startAt });

    [Fact]
    public async Task Booking_takes_the_slot_and_cancelling_frees_it()
    {
        var (_, provider) = await api.SignUpProvider();
        var (customer, auth) = await api.SignUp("customer");
        var slot = (await Slots(provider.Id))[0];
        Assert.True(slot.Available);

        var booking = await (await Book(customer, provider.Id, slot.StartAt)).Read<BookingDto>(HttpStatusCode.Created);
        Assert.Equal((provider.Id, provider.BusinessName), (booking.ProviderId, booking.ProviderName));
        Assert.Equal((auth.User.Id, auth.User.FullName), (booking.CustomerId, booking.CustomerName));
        Assert.Equal((slot.StartAt, slot.EndAt, "confirmed"), (booking.StartAt, booking.EndAt, booking.Status));
        Assert.Equal([false, true, true, true], (await Slots(provider.Id)).Select(s => s.Available));

        var cancelUrl = $"/api/bookings/{booking.Id}/cancel";
        var cancelled = await (await customer.PostAsync(cancelUrl, null)).Read<BookingDto>(HttpStatusCode.OK);
        Assert.Equal("cancelled", cancelled.Status);
        Assert.NotNull(cancelled.CancelledAt);
        await (await customer.PostAsync(cancelUrl, null)).Expect(HttpStatusCode.Conflict);

        await (await Book(customer, provider.Id, slot.StartAt)).Expect(HttpStatusCode.Created);
    }

    [Fact]
    public async Task A_booking_that_has_started_cannot_be_cancelled()
    {
        var (owner, provider) = await api.SignUpProvider();
        var (customer, _) = await api.SignUp("customer");
        var slot = (await Slots(provider.Id))[0];
        var booking = await (await Book(customer, provider.Id, slot.StartAt)).Read<BookingDto>(HttpStatusCode.Created);
        var url = $"/api/bookings/{booking.Id}";

        // The API won't book the past, so move the booking there directly: started, not yet ended.
        var startAt = DateTimeOffset.UtcNow.AddMinutes(-1);
        using (var scope = api.Services.CreateScope())
            await scope.ServiceProvider.GetRequiredService<AppDbContext>().Appointments
                .Where(b => b.Id == booking.Id)
                .ExecuteUpdateAsync(s => s
                    .SetProperty(b => b.StartAt, startAt)
                    .SetProperty(b => b.EndAt, startAt.AddMinutes(30)));

        foreach (var client in new[] { customer, owner })
            await (await client.PostAsync($"{url}/cancel", null)).Expect(HttpStatusCode.Conflict);

        var unchanged = await (await customer.GetAsync(url)).Read<BookingDto>(HttpStatusCode.OK);
        Assert.Equal("confirmed", unchanged.Status);
        Assert.Null(unchanged.CancelledAt);
    }

    [Fact]
    public async Task Simultaneous_bookings_of_one_slot_let_only_one_through()
    {
        var (_, provider) = await api.SignUpProvider();
        var (customer, _) = await api.SignUp("customer");
        var slot = (await Slots(provider.Id))[0];

        var responses = await Task.WhenAll(Enumerable.Range(0, 8)
            .Select(_ => Book(customer, provider.Id, slot.StartAt)));

        Assert.Single(responses, r => r.StatusCode == HttpStatusCode.Created);
        Assert.Equal(7, responses.Count(r => r.StatusCode == HttpStatusCode.Conflict));
    }

    [Fact]
    public async Task Changed_hours_cannot_cause_overlapping_bookings()
    {
        var (owner, provider) = await api.SignUpProvider();
        var (customer, _) = await api.SignUp("customer");
        var original = (await Slots(provider.Id))[0]; // 09:00-09:30
        await (await Book(customer, provider.Id, original.StartAt)).Expect(HttpStatusCode.Created);

        var saved = await owner.PutAsJsonAsync($"/api/providers/{provider.Id}/availability",
            new[] { new { dayOfWeek = (int)Day.DayOfWeek, startTime = "09:15", endTime = "10:15" } });
        await saved.Expect(HttpStatusCode.OK);

        var slots = await Slots(provider.Id); // 09:15 and 09:45
        Assert.Equal([false, true], slots.Select(s => s.Available));
        await (await Book(customer, provider.Id, slots[0].StartAt)).Expect(HttpStatusCode.Conflict);
        await (await Book(customer, provider.Id, slots[1].StartAt)).Expect(HttpStatusCode.Created);
    }

    [Fact]
    public async Task Create_rejects_bad_requests()
    {
        var (owner, provider) = await api.SignUpProvider();
        var (customer, _) = await api.SignUp("customer");
        var slot = (await Slots(provider.Id))[0];

        await (await Book(customer, provider.Id, slot.StartAt.AddMinutes(1))).Expect(HttpStatusCode.BadRequest);
        await (await Book(customer, provider.Id, DateTimeOffset.Parse("2024-01-01T03:30:00Z")))
            .Expect(HttpStatusCode.BadRequest);
        await (await customer.PostAsJsonAsync("/api/bookings", new { })).Expect(HttpStatusCode.BadRequest);
        await (await Book(customer, Guid.NewGuid(), slot.StartAt)).Expect(HttpStatusCode.NotFound);
        await (await Book(owner, provider.Id, slot.StartAt)).Expect(HttpStatusCode.Forbidden);
        await (await Book(api.CreateClient(), provider.Id, slot.StartAt)).Expect(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Only_the_customer_and_provider_can_see_or_cancel_a_booking()
    {
        var (owner, provider) = await api.SignUpProvider();
        var (customer, _) = await api.SignUp("customer");
        var (otherCustomer, _) = await api.SignUp("customer");
        var (otherProvider, _) = await api.SignUpProvider();
        var slot = (await Slots(provider.Id))[0];
        var booking = await (await Book(customer, provider.Id, slot.StartAt)).Read<BookingDto>(HttpStatusCode.Created);
        var url = $"/api/bookings/{booking.Id}";

        foreach (var stranger in new[] { otherCustomer, otherProvider })
        {
            await (await stranger.GetAsync(url)).Expect(HttpStatusCode.Forbidden);
            await (await stranger.PostAsync($"{url}/cancel", null)).Expect(HttpStatusCode.Forbidden);
        }

        await (await customer.GetAsync(url)).Expect(HttpStatusCode.OK);
        await (await owner.GetAsync(url)).Expect(HttpStatusCode.OK);
        await (await customer.GetAsync($"/api/bookings/{Guid.NewGuid()}")).Expect(HttpStatusCode.NotFound);
        await (await owner.PostAsync($"{url}/cancel", null)).Expect(HttpStatusCode.OK);
    }

    [Fact]
    public async Task List_shows_own_bookings_soonest_first_with_filters()
    {
        var (owner, provider) = await api.SignUpProvider();
        var (customer, _) = await api.SignUp("customer");
        var (stranger, _) = await api.SignUp("customer");
        var slots = await Slots(provider.Id);
        var later = await (await Book(customer, provider.Id, slots[2].StartAt)).Read<BookingDto>(HttpStatusCode.Created);
        var sooner = await (await Book(customer, provider.Id, slots[0].StartAt)).Read<BookingDto>(HttpStatusCode.Created);
        await (await customer.PostAsync($"/api/bookings/{later.Id}/cancel", null)).Expect(HttpStatusCode.OK);

        async Task<Guid[]> List(HttpClient client, string query = "") =>
            (await (await client.GetAsync($"/api/bookings{query}")).Read<PageDto<BookingDto>>(HttpStatusCode.OK))
            .Items.Select(b => b.Id).ToArray();

        // An offset other than UTC must work too.
        var boundary = Uri.EscapeDataString(slots[2].StartAt.ToOffset(TimeSpan.FromHours(5.5)).ToString("O"));

        Assert.Equal([sooner.Id, later.Id], await List(customer));
        Assert.Equal([sooner.Id, later.Id], await List(owner));
        Assert.Empty(await List(stranger));
        Assert.Equal([later.Id], await List(customer, "?status=cancelled"));
        Assert.Equal([later.Id], await List(customer, $"?from={boundary}"));
        Assert.Equal([sooner.Id], await List(customer, $"?to={boundary}"));
        Assert.Equal([later.Id], await List(customer, "?page=2&pageSize=1"));

        await (await customer.GetAsync("/api/bookings?status=pending")).Expect(HttpStatusCode.BadRequest);
        await (await api.CreateClient().GetAsync("/api/bookings")).Expect(HttpStatusCode.Unauthorized);
    }
}
