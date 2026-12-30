using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;
using Npgsql;
using Tilesy.Data;
using Tilesy.Models;
using Tilesy.Models.DTOs.Auth;

namespace Tilesy.Endpoints;

public static class AuthEndpoints
{
    private const int MinPasswordLength = 12;
    private const int OwnerId = 1;

    public static void MapAuthEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/auth");

        // Kartan har en ägare. Kontot skapas första gången sidan öppnas, sedan är registreringen stängd.
        // I drift krävs Setup:Code, så att ingen annan på nätet hinner före.
        group.MapGet("/setup", async (ApplicationDbContext db, IHostEnvironment env) =>
            Results.Ok(new { needed = !await db.Users.AnyAsync(), code = !env.IsDevelopment() }));

        group.MapPost("/register", async (RegisterDto dto, ApplicationDbContext db, IConfiguration config, IHostEnvironment env) =>
        {
            if (!env.IsDevelopment() && !IsSetupCode(dto.Code, config["Setup:Code"])) return Results.BadRequest("Fel startkod.");
            if (await db.Users.AnyAsync()) return Results.Conflict("Det finns redan ett konto.");
            if (dto.Password.Length < MinPasswordLength) return Results.BadRequest($"Lösenordet måste ha minst {MinPasswordLength} tecken.");

            var user = new User { Id = OwnerId, Email = dto.Email.Trim().ToLowerInvariant(), PasswordHash = BCrypt.Net.BCrypt.EnhancedHashPassword(dto.Password), CreatedAt = DateTime.UtcNow };
            db.Users.Add(user);
            try
            {
                await db.SaveChangesAsync();
            }
            catch (DbUpdateException e) when (e.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
            {
                // Två samtidiga registreringar: ägaren har alltid samma id, så bara den ena går igenom.
                return Results.Conflict("Det finns redan ett konto.");
            }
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

    private static bool IsSetupCode(string? given, string? expected) =>
        !string.IsNullOrEmpty(expected) && CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(given ?? ""), Encoding.UTF8.GetBytes(expected));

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
