using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace Booking.Api.Services;

public static class Extensions
{
    public static Guid UserId(this ClaimsPrincipal user) => Guid.Parse(user.FindFirstValue("sub")!);

    public static bool IsUniqueViolation(this DbUpdateException e) =>
        e.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation };
}
