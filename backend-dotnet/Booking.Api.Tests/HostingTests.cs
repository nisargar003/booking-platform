using System.Net;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Booking.Api.Tests;

[Collection("api")]
public sealed class HostingTests : IDisposable
{
    private readonly ApiFixture _api;
    private readonly string _webRoot = Directory.CreateTempSubdirectory("wwwroot").FullName;

    public HostingTests(ApiFixture api)
    {
        _api = api;
        File.WriteAllText(Path.Combine(_webRoot, "index.html"), "<h1>the app</h1>");
        File.WriteAllText(Path.Combine(_webRoot, "app.js"), "// script");
    }

    public void Dispose() => Directory.Delete(_webRoot, recursive: true);

    /// <summary>The API as packaged, with the built frontend beside it.</summary>
    private WebApplicationFactory<Program> WithFrontend() =>
        _api.WithWebHostBuilder(b => b.UseWebRoot(_webRoot));

    [Fact]
    public async Task Health_is_ok_when_the_database_answers()
    {
        var response = await _api.CreateClient().GetAsync("/health");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("Healthy", await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Health_fails_when_the_database_is_unreachable()
    {
        using var broken = _api.WithWebHostBuilder(b => b.UseSetting(
            "ConnectionStrings:Default", "Host=localhost;Port=1;Username=x;Password=x;Database=x;Timeout=2"));

        var response = await broken.CreateClient().GetAsync("/health");

        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
    }

    [Theory]
    [InlineData("/")]
    [InlineData("/bookings")]
    [InlineData("/providers/0f8fad5b-d9cb-469f-a165-70867728950e")]
    public async Task Page_addresses_load_the_app(string path)
    {
        using var app = WithFrontend();
        var response = await app.CreateClient().GetAsync(path);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Contains("the app", await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Files_are_served_and_missing_ones_are_not_replaced_by_the_app()
    {
        using var app = WithFrontend();
        var client = app.CreateClient();

        Assert.Equal("// script", await client.GetStringAsync("/app.js"));
        await (await client.GetAsync("/missing.js")).Expect(HttpStatusCode.NotFound);
    }

    [Theory]
    [InlineData("/api")]
    [InlineData("/api/nothing")]
    [InlineData("/api/providers/not-an-id")]
    public async Task Unknown_api_addresses_stay_errors(string path)
    {
        using var app = WithFrontend();
        await (await app.CreateClient().GetAsync(path)).Expect(HttpStatusCode.NotFound);
    }
}
