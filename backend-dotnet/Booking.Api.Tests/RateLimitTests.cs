using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Booking.Api.Tests;

[Collection("api")]
public class RateLimitTests(ApiFixture api)
{
    /// <summary>A separate copy of the API with its own counters and the given limits.</summary>
    private WebApplicationFactory<Program> WithLimits(int perMinute = 1000, int failed = 3, int lockoutSeconds = 900) =>
        api.WithWebHostBuilder(b =>
        {
            b.UseSetting("RateLimits:AuthPerMinute", $"{perMinute}");
            b.UseSetting("RateLimits:FailedLogins", $"{failed}");
            b.UseSetting("RateLimits:LockoutSeconds", $"{lockoutSeconds}");
        });

    private static Task<HttpResponseMessage> LogIn(HttpClient client, string email, string password) =>
        client.PostAsJsonAsync("/api/auth/login", new { email, password });

    [Fact]
    public async Task Login_and_register_share_a_limit_per_address()
    {
        using var limited = WithLimits(perMinute: 2);
        var client = limited.CreateClient();
        client.DefaultRequestHeaders.Add("Origin", "http://localhost:5173");

        var register = await client.PostAsJsonAsync("/api/auth/register",
            new { email = ApiFixture.NewEmail(), password = ApiFixture.Password, fullName = "A", role = "customer" });
        await register.Expect(HttpStatusCode.Created);
        await (await LogIn(client, ApiFixture.NewEmail(), "wrong-password")).Expect(HttpStatusCode.Unauthorized);

        var refused = await LogIn(client, ApiFixture.NewEmail(), "wrong-password");
        await refused.Expect(HttpStatusCode.TooManyRequests);
        Assert.InRange(refused.Headers.RetryAfter!.Delta!.Value.TotalSeconds, 1, 60);
        // The frontend can only show the message if the browser lets it read the response.
        Assert.True(refused.Headers.Contains("Access-Control-Allow-Origin"));

        // Other endpoints are unaffected.
        await (await client.GetAsync("/api/providers")).Expect(HttpStatusCode.OK);
    }

    [Fact]
    public async Task Wrong_passwords_pause_that_email_only()
    {
        var (_, victim) = await api.SignUp("customer");
        var (_, other) = await api.SignUp("customer");
        using var limited = WithLimits();
        var client = limited.CreateClient();

        for (var i = 0; i < 3; i++)
            await (await LogIn(client, victim.User.Email, "wrong-password")).Expect(HttpStatusCode.Unauthorized);

        // Even the right password waits, and changing the email's case doesn't help.
        var refused = await LogIn(client, victim.User.Email.ToUpperInvariant(), ApiFixture.Password);
        await refused.Expect(HttpStatusCode.TooManyRequests);
        Assert.InRange(refused.Headers.RetryAfter!.Delta!.Value.TotalSeconds, 1, 900);

        await (await LogIn(client, other.User.Email, ApiFixture.Password)).Expect(HttpStatusCode.OK);
    }

    [Fact]
    public async Task Simultaneous_guesses_cannot_exceed_the_limit()
    {
        using var limited = WithLimits();
        var client = limited.CreateClient();
        var email = ApiFixture.NewEmail(); // unregistered emails are counted the same way

        var responses = await Task.WhenAll(Enumerable.Range(0, 10)
            .Select(_ => LogIn(client, email, "wrong-password")));

        Assert.Equal(3, responses.Count(r => r.StatusCode == HttpStatusCode.Unauthorized));
        Assert.Equal(7, responses.Count(r => r.StatusCode == HttpStatusCode.TooManyRequests));
    }

    [Fact]
    public async Task A_successful_login_clears_the_count()
    {
        var (_, auth) = await api.SignUp("customer");
        using var limited = WithLimits();
        var client = limited.CreateClient();

        for (var round = 0; round < 2; round++)
        {
            for (var i = 0; i < 2; i++)
                await (await LogIn(client, auth.User.Email, "wrong-password")).Expect(HttpStatusCode.Unauthorized);
            await (await LogIn(client, auth.User.Email, ApiFixture.Password)).Expect(HttpStatusCode.OK);
        }
    }

    [Fact]
    public async Task The_pause_ends()
    {
        var (_, auth) = await api.SignUp("customer");
        using var limited = WithLimits(failed: 1, lockoutSeconds: 1);
        var client = limited.CreateClient();

        await (await LogIn(client, auth.User.Email, "wrong-password")).Expect(HttpStatusCode.Unauthorized);
        await Task.Delay(TimeSpan.FromSeconds(1.5));
        await (await LogIn(client, auth.User.Email, ApiFixture.Password)).Expect(HttpStatusCode.OK);
    }
}
