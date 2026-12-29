using System.Globalization;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;

namespace Booking.Api.Services;

public static class RateLimiting
{
    /// <summary>Shared by login and register: a number of requests a minute from each IP address.</summary>
    public const string Auth = "auth";

    public static IServiceCollection AddAuthRateLimit(this IServiceCollection services) =>
        services.AddRateLimiter(options =>
        {
            options.AddPolicy(Auth, http =>
            {
                var permits = http.RequestServices.GetRequiredService<IConfiguration>()
                    .GetValue("RateLimits:AuthPerMinute", 10);
                return RateLimitPartition.GetFixedWindowLimiter(
                    http.Connection.RemoteIpAddress?.ToString() ?? "unknown",
                    _ => new FixedWindowRateLimiterOptions { PermitLimit = permits, Window = TimeSpan.FromMinutes(1) });
            });

            options.OnRejected = async (context, _) =>
            {
                var wait = context.Lease.TryGetMetadata(MetadataName.RetryAfter, out var after)
                    ? after
                    : TimeSpan.FromMinutes(1);
                await TooMany(context.HttpContext.Response, wait).ExecuteAsync(context.HttpContext);
            };
        });

    /// <summary>A 429 problem response that says when to try again.</summary>
    public static IResult TooMany(HttpResponse response, TimeSpan wait)
    {
        var seconds = Math.Max(1, (int)Math.Ceiling(wait.TotalSeconds));
        response.Headers.RetryAfter = seconds.ToString(CultureInfo.InvariantCulture);
        var minutes = (seconds + 59) / 60;
        return Results.Problem(
            $"Too many attempts. Try again in {minutes} {(minutes == 1 ? "minute" : "minutes")}.",
            statusCode: StatusCodes.Status429TooManyRequests);
    }
}
