using System.Security.Cryptography;
using System.Text;

namespace Tilesy.Services;

public static class ApiTokenService
{
    public const string Prefix = "tilesy_";

    public static string Generate() => Prefix + Convert.ToHexStringLower(RandomNumberGenerator.GetBytes(32));

    public static string Hash(string token) => Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(token)));
}
