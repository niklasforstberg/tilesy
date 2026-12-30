using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;
using Tilesy.Data;
using Tilesy.Models;
using Tilesy.Models.DTOs.Auth;

namespace Tilesy.Endpoints;

public static class AuthEndpoints
{
    private const int MinPasswordLength = 12;

    public static void MapAuthEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/auth");

        // Kartan har en ägare. Kontot skapas första gången sidan öppnas, sedan är registreringen stängd.
        group.MapGet("/setup", async (ApplicationDbContext db) => Results.Ok(new { needed = !await db.Users.AnyAsync() }));

        group.MapPost("/register", async (LoginDto dto, ApplicationDbContext db, IConfiguration config) =>
        {
            if (await db.Users.AnyAsync()) return Results.Conflict("Det finns redan ett konto.");
            if (dto.Password.Length < MinPasswordLength) return Results.BadRequest($"Lösenordet måste ha minst {MinPasswordLength} tecken.");

            var user = new User { Email = dto.Email.Trim().ToLowerInvariant(), PasswordHash = BCrypt.Net.BCrypt.EnhancedHashPassword(dto.Password), CreatedAt = DateTime.UtcNow };
            db.Users.Add(user);
            await db.SaveChangesAsync();
            return Results.Ok(new { token = CreateToken(user, config) });
        }).RequireRateLimiting("login");

        group.MapPost("/login", async (LoginDto dto, ApplicationDbContext db, IConfiguration config, ILoggerFactory loggers) =>
        {
            var email = dto.Email.Trim().ToLowerInvariant();
            var user = await db.Users.FirstOrDefaultAsync(u => u.Email == email);
            if (user == null || !BCrypt.Net.BCrypt.EnhancedVerify(dto.Password, user.PasswordHash))
            {
                loggers.CreateLogger("Security").LogWarning("Misslyckad inloggning");
                return Results.BadRequest("Fel e-post eller lösenord.");
            }
            return Results.Ok(new { token = CreateToken(user, config) });
        }).RequireRateLimiting("login");
    }

    // Gäller i ett år, så att man slipper logga in. Byt Jwt:Key för att logga ut alla.
    private static string CreateToken(User user, IConfiguration config) =>
        new JsonWebTokenHandler().CreateToken(new SecurityTokenDescriptor
        {
            Issuer = config["Jwt:Issuer"],
            Audience = config["Jwt:Audience"],
            Subject = new ClaimsIdentity([new Claim(ClaimTypes.NameIdentifier, user.Id.ToString())]),
            Expires = DateTime.UtcNow.AddYears(1),
            SigningCredentials = new SigningCredentials(new SymmetricSecurityKey(Convert.FromBase64String(config["Jwt:Key"]!)), SecurityAlgorithms.HmacSha256),
        });
}
