using System.Security.Claims;
using System.Text.Encodings.Web;
using Microsoft.AspNetCore.Authentication;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Tilesy.Data;
using Tilesy.Services;

namespace Tilesy.Infrastructure;

// Tar emot "Authorization: Bearer tilesy_..." från datorer som rapporterar till kartan.
public class ApiTokenAuthenticationHandler(
    IOptionsMonitor<AuthenticationSchemeOptions> options, ILoggerFactory logger, UrlEncoder encoder, ApplicationDbContext db)
    : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    public const string SchemeName = "ApiToken";
    private static readonly TimeSpan LastUsedWriteInterval = TimeSpan.FromMinutes(5);

    protected override async Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        var header = Request.Headers.Authorization.ToString();
        if (!header.StartsWith($"Bearer {ApiTokenService.Prefix}", StringComparison.Ordinal)) return AuthenticateResult.NoResult();

        var hash = ApiTokenService.Hash(header["Bearer ".Length..].Trim());
        var token = await db.ApiTokens.FirstOrDefaultAsync(t => t.TokenHash == hash && t.RevokedAt == null);
        if (token == null) return AuthenticateResult.Fail("Ogiltig token.");

        if (token.LastUsedAt == null || DateTime.UtcNow - token.LastUsedAt > LastUsedWriteInterval)
        {
            token.LastUsedAt = DateTime.UtcNow;
            await db.SaveChangesAsync();
        }

        var identity = new ClaimsIdentity([new Claim(ClaimTypes.NameIdentifier, token.UserId.ToString())], SchemeName);
        return AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(identity), SchemeName));
    }
}
