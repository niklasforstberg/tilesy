using System.ComponentModel.DataAnnotations;

namespace Tilesy.Models.DTOs.ApiToken;

public record ApiTokenCreateRequest([Required, MaxLength(100)] string Name);
public record ApiTokenCreatedResponse(int Id, string Name, string Token);
public record ApiTokenResponse(int Id, string Name, DateTime CreatedAt, DateTime? LastUsedAt);
