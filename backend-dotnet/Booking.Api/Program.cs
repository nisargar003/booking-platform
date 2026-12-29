using System.Text;
using Booking.Api.Data;
using Booking.Api.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers();
builder.Services.AddProblemDetails();
builder.Services.AddOpenApi();
builder.Services.AddDbContext<AppDbContext>(options => options
    .UseNpgsql(builder.Configuration.GetConnectionString("Default"))
    .UseSnakeCaseNamingConvention());

builder.Services.AddCors(o => o.AddDefaultPolicy(p => p
    .WithOrigins(builder.Configuration.GetSection("Cors:Origins").Get<string[]>() ?? [])
    .AllowAnyHeader()
    .AllowAnyMethod()));

builder.Services.AddSingleton<TokenService>();
builder.Services.AddSingleton<LoginAttempts>();
builder.Services.AddAuthRateLimit();
builder.Services.AddHealthChecks().AddCheck<DatabaseHealthCheck>("database");
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(o =>
    {
        o.MapInboundClaims = false;
        o.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = false,
            ValidateAudience = false,
            IssuerSigningKey = new SymmetricSecurityKey(
                Encoding.UTF8.GetBytes(builder.Configuration["Jwt:Key"]!)),
            RoleClaimType = "role"
        };
    });

var app = builder.Build();

// Development updates the database on start. Elsewhere, run the app with "migrate" first.
var migrateOnly = args.Contains("migrate");
if (migrateOnly || app.Environment.IsDevelopment())
{
    var ran = await Migrator.ApplyAsync(
        app.Configuration.GetConnectionString("Default")!, Path.Combine(AppContext.BaseDirectory, "db"));
    foreach (var name in ran) app.Logger.LogInformation("Applied database migration {Name}", name);
    if (migrateOnly) return;
}

app.UseExceptionHandler();
app.UseStatusCodePages(); // gives empty 401/403/404 responses a problem+json body

if (app.Environment.IsDevelopment())
    app.MapOpenApi();
else
    app.UseHttpsRedirection();

// The built frontend, when it has been copied into wwwroot (see the Dockerfile).
app.UseStaticFiles();
app.UseCors();
app.UseRateLimiter(); // after CORS, so the frontend can read a 429
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();
app.MapHealthChecks("/health");
// Page addresses such as /bookings load the frontend; unknown API addresses must not.
app.MapFallback("/api/{**path}", () => Results.NotFound());
app.MapFallbackToFile("index.html");

app.Run();
