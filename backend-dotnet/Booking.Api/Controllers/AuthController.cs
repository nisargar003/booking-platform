using Booking.Api.Data;
using Booking.Api.Dtos;
using Booking.Api.Models;
using Booking.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

namespace Booking.Api.Controllers;

[ApiController]
[Route("api/auth")]
public class AuthController(AppDbContext db, TokenService tokens, LoginAttempts attempts) : ControllerBase
{
    [EnableRateLimiting(RateLimiting.Auth)]
    [HttpPost("register")]
    public async Task<IActionResult> Register(RegisterRequest req)
    {
        var email = Normalize(req.Email);
        if (await db.Users.AnyAsync(u => u.Email == email))
            return EmailTaken();

        var user = new User
        {
            Email = email,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(req.Password),
            FullName = req.FullName.Trim(),
            Role = req.Role
        };
        db.Users.Add(user);

        try
        {
            await db.SaveChangesAsync();
        }
        catch (DbUpdateException e) when (e.IsUniqueViolation())
        {
            return EmailTaken(); // someone registered it after the check above
        }

        return StatusCode(201, tokens.Create(user));
    }

    [EnableRateLimiting(RateLimiting.Auth)]
    [HttpPost("login")]
    public async Task<IActionResult> Login(LoginRequest req)
    {
        var email = Normalize(req.Email);
        // Unknown emails are counted too, so a pause doesn't reveal who is registered.
        if (attempts.Begin(email) is { } wait)
            return new HttpActionResult(RateLimiting.TooMany(Response, wait));

        var user = await db.Users.SingleOrDefaultAsync(u => u.Email == email);

        if (user is null || !BCrypt.Net.BCrypt.Verify(req.Password, user.PasswordHash))
            return Problem("Invalid email or password.", statusCode: 401);

        attempts.Succeeded(email);
        return Ok(tokens.Create(user));
    }

    [Authorize]
    [HttpGet("me")]
    public async Task<IActionResult> Me()
    {
        var user = await db.Users.FindAsync(User.UserId());
        return user is null ? Unauthorized() : Ok(UserDto.From(user));
    }

    private static string Normalize(string email) => email.Trim().ToLowerInvariant();

    private sealed class HttpActionResult(IResult result) : IActionResult
    {
        public Task ExecuteResultAsync(ActionContext context) => result.ExecuteAsync(context.HttpContext);
    }

    private ObjectResult EmailTaken() => Problem("Email is already registered.", statusCode: 409);
}
