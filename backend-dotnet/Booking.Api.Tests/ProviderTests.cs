using System.Net;
using System.Net.Http.Json;
using Booking.Api.Dtos;

namespace Booking.Api.Tests;

[Collection("api")]
public class ProviderTests(ApiFixture api)
{
    [Fact]
    public async Task Profile_can_be_created_once_and_read_by_anyone()
    {
        var (client, provider) = await api.SignUpProvider();
        Assert.Equal(30, provider.SlotDurationMinutes);

        var read = await api.CreateClient().GetAsync($"/api/providers/{provider.Id}");
        Assert.Equal(provider, await read.Read<ProviderDto>(HttpStatusCode.OK));

        var again = await client.PostAsJsonAsync("/api/providers",
            new { businessName = "Second", timeZone = "UTC" });
        await again.Expect(HttpStatusCode.Conflict);
    }

    [Theory]
    [InlineData("", "UTC", 30)]
    [InlineData("Clinic", "Mars/Olympus", 30)]
    [InlineData("Clinic", "India Standard Time", 30)] // a Windows name, not IANA
    [InlineData("Clinic", "UTC", 4)]
    public async Task Create_rejects_invalid_input(string businessName, string timeZone, int slotDurationMinutes)
    {
        var (client, _) = await api.SignUp("provider");
        var response = await client.PostAsJsonAsync("/api/providers",
            new { businessName, timeZone, slotDurationMinutes });
        await response.Expect(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Providers_can_find_their_own_profile()
    {
        const string url = "/api/providers/me";
        var (client, provider) = await api.SignUpProvider();
        Assert.Equal(provider, await (await client.GetAsync(url)).Read<ProviderDto>(HttpStatusCode.OK));

        var (withoutProfile, _) = await api.SignUp("provider");
        await (await withoutProfile.GetAsync(url)).Expect(HttpStatusCode.NotFound);

        var (customer, _) = await api.SignUp("customer");
        await (await customer.GetAsync(url)).Expect(HttpStatusCode.Forbidden);
        await (await api.CreateClient().GetAsync(url)).Expect(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task The_owner_can_edit_their_profile()
    {
        var (client, provider) = await api.SignUpProvider();
        var url = $"/api/providers/{provider.Id}";
        var expected = provider with
        {
            BusinessName = "New name", Description = "About us", TimeZone = "Europe/London", SlotDurationMinutes = 60
        };

        var saved = await client.PutAsJsonAsync(url, new
        {
            businessName = "  New name ", description = "About us", timeZone = "Europe/London", slotDurationMinutes = 60
        });
        Assert.Equal(expected, await saved.Read<ProviderDto>(HttpStatusCode.OK));
        Assert.Equal(expected, await (await api.CreateClient().GetAsync(url)).Read<ProviderDto>(HttpStatusCode.OK));

        // Slots follow the new zone and length: 09:00-11:00 in London is two hour-long slots.
        var slots = await (await api.CreateClient().GetAsync($"{url}/slots?from=2027-01-04&to=2027-01-04"))
            .Read<SlotDto[]>(HttpStatusCode.OK);
        Assert.Equal(2, slots.Length);
        Assert.Equal(DateTimeOffset.Parse("2027-01-04T09:00:00Z"), slots[0].StartAt);

        var cleared = await client.PutAsJsonAsync(url,
            new { businessName = "New name", timeZone = "Europe/London", slotDurationMinutes = 60 });
        Assert.Null((await cleared.Read<ProviderDto>(HttpStatusCode.OK)).Description);
    }

    [Theory]
    [InlineData("", "UTC", 30)]
    [InlineData("Clinic", "India Standard Time", 30)]
    [InlineData("Clinic", "UTC", 481)]
    [InlineData("Clinic", "UTC", null)]
    public async Task Edit_rejects_invalid_input(string businessName, string timeZone, int? slotDurationMinutes)
    {
        var (client, provider) = await api.SignUpProvider();
        var response = await client.PutAsJsonAsync($"/api/providers/{provider.Id}",
            new { businessName, timeZone, slotDurationMinutes });
        await response.Expect(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Only_the_owner_can_edit_a_profile()
    {
        var (_, provider) = await api.SignUpProvider();
        var (other, _) = await api.SignUpProvider();
        var (customer, _) = await api.SignUp("customer");
        var url = $"/api/providers/{provider.Id}";
        var body = new { businessName = "Taken over", timeZone = "UTC", slotDurationMinutes = 30 };

        await (await other.PutAsJsonAsync(url, body)).Expect(HttpStatusCode.Forbidden);
        await (await customer.PutAsJsonAsync(url, body)).Expect(HttpStatusCode.Forbidden);
        await (await api.CreateClient().PutAsJsonAsync(url, body)).Expect(HttpStatusCode.Unauthorized);
        await (await other.PutAsJsonAsync($"/api/providers/{Guid.NewGuid()}", body))
            .Expect(HttpStatusCode.NotFound);
        Assert.Equal(provider, await (await other.GetAsync(url)).Read<ProviderDto>(HttpStatusCode.OK));
    }

    [Fact]
    public async Task Customers_cannot_create_a_profile()
    {
        var (client, _) = await api.SignUp("customer");
        var response = await client.PostAsJsonAsync("/api/providers", new { businessName = "X", timeZone = "UTC" });
        await response.Expect(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task List_searches_and_pages()
    {
        var tag = Guid.NewGuid().ToString("N");
        foreach (var name in new[] { "C", "A", "B" })
            await api.SignUpProvider($"{tag} 100% {name}");
        var client = api.CreateClient();

        var second = await (await client.GetAsync($"/api/providers?search={tag.ToUpperInvariant()}&page=2&pageSize=2"))
            .Read<PageDto<ProviderDto>>(HttpStatusCode.OK);
        Assert.Equal($"{tag} 100% C", Assert.Single(second.Items).BusinessName);
        Assert.Equal((2, 2, 3, 2), (second.Page, second.PageSize, second.TotalCount, second.TotalPages));

        // % and _ are plain characters in a search, not wildcards.
        var literal = await (await client.GetAsync($"/api/providers?search={tag}%25A"))
            .Read<PageDto<ProviderDto>>(HttpStatusCode.OK);
        Assert.Empty(literal.Items);

        var farPage = await (await client.GetAsync($"/api/providers?page={int.MaxValue}&pageSize=100"))
            .Read<PageDto<ProviderDto>>(HttpStatusCode.OK);
        Assert.Empty(farPage.Items);
    }

    [Theory]
    [InlineData("page=0")]
    [InlineData("pageSize=101")]
    public async Task List_rejects_invalid_paging(string query) =>
        await (await api.CreateClient().GetAsync($"/api/providers?{query}")).Expect(HttpStatusCode.BadRequest);

    [Fact]
    public async Task Availability_is_replaced_and_returned_in_order()
    {
        var (client, provider) = await api.SignUpProvider();
        var url = $"/api/providers/{provider.Id}/availability";
        AvailabilityRuleDto[] expected = [new(1, "09:00", "12:00"), new(1, "13:00", "17:00")];

        var saved = await client.PutAsJsonAsync(url, expected.Reverse());
        Assert.Equal(expected, await saved.Read<AvailabilityRuleDto[]>(HttpStatusCode.OK));

        var read = await api.CreateClient().GetAsync(url);
        Assert.Equal(expected, await read.Read<AvailabilityRuleDto[]>(HttpStatusCode.OK));
    }

    public static TheoryData<string> InvalidRules => new()
    {
        """[{"dayOfWeek":7,"startTime":"09:00","endTime":"10:00"}]""",
        """[{"startTime":"09:00","endTime":"10:00"}]""",
        """[{"dayOfWeek":1,"startTime":"9:00","endTime":"10:00"}]""",
        """[{"dayOfWeek":1,"startTime":"10:00","endTime":"10:00"}]""",
        """[{"dayOfWeek":1,"startTime":"09:00","endTime":"11:00"},{"dayOfWeek":1,"startTime":"10:00","endTime":"12:00"}]""",
        "[null]",
        "[" + string.Join(",", Enumerable.Range(0, 51).Select(i =>
            $$"""{"dayOfWeek":{{i % 7}},"startTime":"{{i / 7:00}}:00","endTime":"{{i / 7:00}}:30"}""")) + "]"
    };

    [Theory]
    [MemberData(nameof(InvalidRules))]
    public async Task Availability_rejects_invalid_rules(string json)
    {
        var (client, provider) = await api.SignUpProvider();
        var response = await client.PutAsync($"/api/providers/{provider.Id}/availability",
            new StringContent(json, System.Text.Encoding.UTF8, "application/json"));
        await response.Expect(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Only_the_owner_can_replace_availability()
    {
        var (_, provider) = await api.SignUpProvider();
        var (other, _) = await api.SignUpProvider();
        var (customer, _) = await api.SignUp("customer");
        var url = $"/api/providers/{provider.Id}/availability";
        var none = Array.Empty<object>();

        await (await other.PutAsJsonAsync(url, none)).Expect(HttpStatusCode.Forbidden);
        await (await customer.PutAsJsonAsync(url, none)).Expect(HttpStatusCode.Forbidden);
        await (await api.CreateClient().PutAsJsonAsync(url, none)).Expect(HttpStatusCode.Unauthorized);
        await (await other.PutAsJsonAsync($"/api/providers/{Guid.NewGuid()}/availability", none))
            .Expect(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Slots_cover_the_range_and_mark_past_ones_unavailable()
    {
        var (_, provider) = await api.SignUpProvider();
        var client = api.CreateClient();
        var url = $"/api/providers/{provider.Id}/slots";

        var past = await (await client.GetAsync($"{url}?from=2024-01-01&to=2024-01-02"))
            .Read<SlotDto[]>(HttpStatusCode.OK);
        Assert.Equal(8, past.Length);
        Assert.All(past, s => Assert.False(s.Available));
        Assert.Equal(DateTimeOffset.Parse("2024-01-01T03:30:00Z"), past[0].StartAt);
        Assert.Equal(DateTimeOffset.Parse("2024-01-01T04:00:00Z"), past[0].EndAt);

        await (await client.GetAsync($"{url}?from=2024-01-01&to=2024-01-31")).Expect(HttpStatusCode.OK);
    }

    [Theory]
    [InlineData("")]
    [InlineData("?from=2027-01-01")]
    [InlineData("?from=2027-01-02&to=2027-01-01")]
    [InlineData("?from=2027-01-01&to=2027-02-01")] // 32 days
    public async Task Slots_reject_an_invalid_range(string query)
    {
        var (_, provider) = await api.SignUpProvider();
        await (await api.CreateClient().GetAsync($"/api/providers/{provider.Id}/slots{query}"))
            .Expect(HttpStatusCode.BadRequest);
    }

    [Theory]
    [InlineData("")]
    [InlineData("/availability")]
    [InlineData("/slots?from=2027-01-01&to=2027-01-02")]
    public async Task Unknown_provider_is_not_found(string path) =>
        await (await api.CreateClient().GetAsync($"/api/providers/{Guid.NewGuid()}{path}"))
            .Expect(HttpStatusCode.NotFound);
}
