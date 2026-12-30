using System.Text.Json;

namespace Tilesy.Models.DTOs.World;

// Samma form läses och seedas. Tider är millisekunder sedan 1970, som i JavaScript.
public record WorldDto(long? ScannedAt, PlaceDto? Place, List<string> Ignore, List<RegionDto> Regions, List<ProjectDto> Projects);
public record PlaceDto(double Latitude, double Longitude);
public record RegionDto(string Id, string Name, double X, double Z, string Color, string Style, string? Group);
public record ProjectDto(
    string Id, string Name, string Region, int Col, int Row, List<string> Paths, bool Private,
    string About, string? Why, string? Recent, DateOnly? RecentAt, JsonElement Landmark,
    List<DecisionDto> Decisions, ActivityDto? Activity);
public record DecisionDto(int Id, string Question, List<string>? Options, string Source);
public record ActivityDto(int Files, int Commits, long? LastActive, JsonElement Log, List<string> Waiting);
