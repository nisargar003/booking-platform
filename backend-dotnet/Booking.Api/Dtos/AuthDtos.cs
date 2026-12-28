using System.ComponentModel.DataAnnotations;
using Booking.Api.Models;

namespace Booking.Api.Dtos;

public record RegisterRequest(
    [Required, EmailAddress, MaxLength(254)] string Email,
    [Required, MinLength(8), MaxLength(100)] string Password,
    [Required, MaxLength(100)] string FullName,
    [Required, RegularExpression("^(customer|provider)$")] string Role);

public record LoginRequest([Required, EmailAddress] string Email, [Required] string Password);

public record UserDto(Guid Id, string Email, string FullName, string Role)
{
    public static UserDto From(User u) => new(u.Id, u.Email, u.FullName, u.Role);
}

public record AuthResponse(string Token, DateTimeOffset ExpiresAt, UserDto User);
