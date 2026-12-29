using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Booking.Api.Data;
using Booking.Api.Dtos;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Npgsql;
using Testcontainers.PostgreSql;

namespace Booking.Api.Tests;

[CollectionDefinition("api")]
public class ApiCollection : ICollectionFixture<ApiFixture>;

/// <summary>Runs the API against a temporary PostgreSQL container with the real schema.</summary>
public class ApiFixture : WebApplicationFactory<Program>, IAsyncLifetime
{
    public const string Password = "test-password-1";

    private readonly PostgreSqlContainer _db = new PostgreSqlBuilder("postgres:17").Build();

    public async Task InitializeAsync()
    {
        await _db.StartAsync();
        await Migrator.ApplyAsync(_db.GetConnectionString(), Path.Combine(AppContext.BaseDirectory, "db"));
    }

    /// <summary>Another database on the same server, for tests that change the schema.</summary>
    public async Task<string> CreateEmptyDatabase()
    {
        var name = $"test_{Guid.NewGuid():N}";
        var result = await _db.ExecScriptAsync($"CREATE DATABASE {name}");
        if (result.ExitCode != 0) throw new InvalidOperationException(result.Stderr);
        return new NpgsqlConnectionStringBuilder(_db.GetConnectionString()) { Database = name }.ConnectionString;
    }

    async Task IAsyncLifetime.DisposeAsync()
    {
        await base.DisposeAsync();
        await _db.DisposeAsync();
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        // Not Development, so a developer's user secrets can never point tests at a real database.
        builder.UseEnvironment("Testing");
        builder.UseSetting("ConnectionStrings:Default", _db.GetConnectionString());
        builder.UseSetting("Jwt:Key", "test-only-signing-key-0123456789-0123456789");
        // Tests share one address and register many users; RateLimitTests lowers this again.
        builder.UseSetting("RateLimits:AuthPerMinute", "100000");
    }

    public static string NewEmail() => $"{Guid.NewGuid():N}@example.test";

    /// <summary>Registers a new user and returns a client signed in as them.</summary>
    public async Task<(HttpClient Client, AuthResponse Auth)> SignUp(string role)
    {
        var client = CreateClient();
        var response = await client.PostAsJsonAsync("/api/auth/register",
            new { email = NewEmail(), password = Password, fullName = $"Test {role}", role });
        var auth = await response.Read<AuthResponse>(HttpStatusCode.Created);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.Token);
        return (client, auth);
    }

    /// <summary>Creates a provider in Asia/Kolkata who is open 09:00-11:00 every day.</summary>
    public async Task<(HttpClient Client, ProviderDto Provider)> SignUpProvider(string? businessName = null)
    {
        var (client, _) = await SignUp("provider");
        var created = await client.PostAsJsonAsync("/api/providers",
            new { businessName = businessName ?? "Test Clinic", timeZone = "Asia/Kolkata" });
        var provider = await created.Read<ProviderDto>(HttpStatusCode.Created);

        var saved = await client.PutAsJsonAsync($"/api/providers/{provider.Id}/availability",
            Enumerable.Range(0, 7).Select(d => new { dayOfWeek = d, startTime = "09:00", endTime = "11:00" }));
        await saved.Expect(HttpStatusCode.OK);
        return (client, provider);
    }
}

public static class ResponseExtensions
{
    public static async Task<T> Read<T>(this HttpResponseMessage response, HttpStatusCode expected)
    {
        var body = await response.Content.ReadAsStringAsync();
        Assert.True(response.StatusCode == expected,
            $"Expected {(int)expected} but got {(int)response.StatusCode}: {body}");
        return JsonSerializer.Deserialize<T>(body, JsonSerializerOptions.Web)!;
    }

    /// <summary>Checks the status, and that every error has a problem+json body.</summary>
    public static async Task Expect(this HttpResponseMessage response, HttpStatusCode expected)
    {
        var body = await response.Read<JsonElement>(expected);
        if ((int)expected < 400) return;
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        Assert.Equal((int)expected, body.GetProperty("status").GetInt32());
    }
}
