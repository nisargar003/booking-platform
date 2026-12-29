using Microsoft.Extensions.Caching.Memory;

namespace Booking.Api.Services;

/// <summary>
/// Pauses logins for an email after too many wrong passwords, wherever they come from.
/// Counts are held in memory, so they reset on restart and are not shared between servers.
/// </summary>
public class LoginAttempts(IConfiguration config)
{
    private readonly MemoryCache _cache = new(new MemoryCacheOptions());
    private readonly int _limit = config.GetValue("RateLimits:FailedLogins", 10);
    private readonly TimeSpan _pause = TimeSpan.FromSeconds(config.GetValue("RateLimits:LockoutSeconds", 900));

    private sealed class Entry
    {
        public int Count;
        public DateTimeOffset Until;
    }

    /// <summary>
    /// Counts an attempt before the password is checked, so simultaneous guesses can't slip past.
    /// Returns how long to wait if the email has none left.
    /// </summary>
    public TimeSpan? Begin(string email)
    {
        lock (_cache)
        {
            var entry = _cache.GetOrCreate(email, e =>
            {
                e.AbsoluteExpirationRelativeToNow = _pause;
                return new Entry { Until = DateTimeOffset.UtcNow + _pause };
            })!;

            if (entry.Count >= _limit) return entry.Until - DateTimeOffset.UtcNow;
            entry.Count++;
            return null;
        }
    }

    public void Succeeded(string email) => _cache.Remove(email);
}
