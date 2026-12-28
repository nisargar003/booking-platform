using System.Net;
using System.Net.Http.Json;
using Booking.Api.Dtos;

namespace Booking.Api.Tests;

[Collection("api")]
public class AuthTests(ApiFixture api)
{
    [Theory]
    [InlineData("customer")]
    [InlineData("provider")]
    public async Task Register_login_and_me_return_the_same_user(string role)
    {
        var (client, registered) = await api.SignUp(role);
        Assert.Equal(role, registered.User.Role);
        Assert.True(registered.ExpiresAt > DateTimeOffset.UtcNow);

        // Email is not case-sensitive.
        var login = await client.PostAsJsonAsync("/api/auth/login",
            new { email = registered.User.Email.ToUpperInvariant(), password = ApiFixture.Password });
        Assert.Equal(registered.User, (await login.Read<AuthResponse>(HttpStatusCode.OK)).User);

        var me = await client.GetAsync("/api/auth/me");
        Assert.Equal(registered.User, await me.Read<UserDto>(HttpStatusCode.OK));
    }

    [Theory]
    [InlineData("not-an-email", "long-enough", "customer")]
    [InlineData("a@example.test", "short", "customer")]
    [InlineData("a@example.test", "long-enough", "admin")]
    public async Task Register_rejects_invalid_input(string email, string password, string role)
    {
        var response = await api.CreateClient().PostAsJsonAsync("/api/auth/register",
            new { email, password, fullName = "A", role });
        await response.Expect(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Registering_an_email_twice_at_once_creates_one_account()
    {
        var client = api.CreateClient();
        var body = new { email = ApiFixture.NewEmail(), password = ApiFixture.Password, fullName = "A", role = "customer" };
        var responses = await Task.WhenAll(Enumerable.Range(0, 5)
            .Select(_ => client.PostAsJsonAsync("/api/auth/register", body)));

        Assert.Single(responses, r => r.StatusCode == HttpStatusCode.Created);
        Assert.Equal(4, responses.Count(r => r.StatusCode == HttpStatusCode.Conflict));
    }

    [Fact]
    public async Task Wrong_password_and_missing_token_are_unauthorized()
    {
        var (_, auth) = await api.SignUp("customer");
        var client = api.CreateClient();

        var login = await client.PostAsJsonAsync("/api/auth/login",
            new { email = auth.User.Email, password = "wrong-password" });
        await login.Expect(HttpStatusCode.Unauthorized);
        await (await client.GetAsync("/api/auth/me")).Expect(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Frontend_origin_is_allowed_by_cors()
    {
        var request = new HttpRequestMessage(HttpMethod.Options, "/api/bookings");
        request.Headers.Add("Origin", "http://localhost:5173");
        request.Headers.Add("Access-Control-Request-Method", "POST");
        request.Headers.Add("Access-Control-Request-Headers", "authorization,content-type");

        var response = await api.CreateClient().SendAsync(request);
        Assert.Equal("http://localhost:5173",
            Assert.Single(response.Headers.GetValues("Access-Control-Allow-Origin")));
    }
}
