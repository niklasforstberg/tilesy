using System.Text.Json;

namespace Tilesy.Models;

public class Project
{
    public required string Id { get; set; }
    public required string RegionId { get; set; }
    public Region? Region { get; set; }
    public int Position { get; set; }
    public required string Name { get; set; }
    public int Col { get; set; }
    public int Row { get; set; }
    /// <summary>Mappar på den dator som skannar.</summary>
    public List<string> Paths { get; set; } = [];
    /// <summary>Bara antal filer och datum får läsas.</summary>
    public bool Private { get; set; }
    public required string About { get; set; }
    public string? Why { get; set; }
    public string? Recent { get; set; }
    public DateOnly? RecentAt { get; set; }
    /// <summary>Landmärkets delar, i klientens format.</summary>
    public JsonElement Landmark { get; set; }

    public List<Decision> Decisions { get; set; } = [];
    public ProjectActivity? Activity { get; set; }
}
