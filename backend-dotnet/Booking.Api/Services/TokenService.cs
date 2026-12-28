using System.Text;
using Booking.Api.Dtos;
using Booking.Api.Models;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace Booking.Api.Services;

public class TokenService(IConfiguration config)
{
    public AuthResponse Create(User user)
    {
        // JWT expiry has whole-second precision, so report exactly what the token holds.
        var expiresAt = DateTimeOffset.FromUnixTimeSeconds(
            DateTimeOffset.UtcNow.AddHours(2).ToUnixTimeSeconds());

        var token = new JsonWebTokenHandler().CreateToken(new SecurityTokenDescriptor
        {
            Claims = new Dictionary<string, object>
            {
                ["sub"] = user.Id.ToString(),
                ["email"] = user.Email,
                ["role"] = user.Role
            },
            Expires = expiresAt.UtcDateTime,
            SigningCredentials = new SigningCredentials(
                new SymmetricSecurityKey(Encoding.UTF8.GetBytes(config["Jwt:Key"]!)),
                SecurityAlgorithms.HmacSha256)
        });

        return new AuthResponse(token, expiresAt, UserDto.From(user));
    }
}
