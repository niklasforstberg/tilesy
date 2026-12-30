using System.Security.Claims;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Tilesy.Data;
using Tilesy.Models;
using Tilesy.Models.DTOs.ApiToken;
using Tilesy.Services;

namespace Tilesy.Endpoints;

public static class ApiTokenEndpoints
{
    public static void MapApiTokenEndpoints(this IEndpointRouteBuilder app)
    {
        // Kräver inloggning. En token kan inte användas för att skapa fler.
        var group = app.MapGroup("/api/api-tokens").RequireAuthorization(policy => policy
            .AddAuthenticationSchemes(JwtBearerDefaults.AuthenticationScheme)
            .RequireAuthenticatedUser());

        group.MapGet("/", async (ApplicationDbContext db) => await db.ApiTokens
            .Where(t => t.RevokedAt == null)
            .OrderByDescending(t => t.CreatedAt)
            .Select(t => new ApiTokenResponse(t.Id, t.Name, t.CreatedAt, t.LastUsedAt))
            .ToListAsync());

        group.MapPost("/", async (ApiTokenCreateRequest request, ApplicationDbContext db, ClaimsPrincipal user) =>
        {
            var plaintext = ApiTokenService.Generate();
            var token = new ApiToken
            {
                UserId = int.Parse(user.FindFirstValue(ClaimTypes.NameIdentifier)!),
                Name = request.Name,
                TokenHash = ApiTokenService.Hash(plaintext),
                CreatedAt = DateTime.UtcNow,
            };
            db.ApiTokens.Add(token);
            await db.SaveChangesAsync();
            return Results.Ok(new ApiTokenCreatedResponse(token.Id, token.Name, plaintext));
        });

        group.MapDelete("/{id:int}", async (int id, ApplicationDbContext db) =>
            await db.ApiTokens.Where(t => t.Id == id && t.RevokedAt == null).ExecuteUpdateAsync(s => s.SetProperty(t => t.RevokedAt, DateTime.UtcNow)) == 1
                ? Results.NoContent()
                : Results.NotFound());
    }
}
