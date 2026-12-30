namespace Tilesy.Models;

public class Decision
{
    public int Id { get; set; }
    public string ProjectId { get; set; } = "";
    public required string Question { get; set; }
    public List<string>? Options { get; set; }
    /// <summary>Var frågan kommer ifrån, till exempel ett dokument.</summary>
    public required string Source { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? ResolvedAt { get; set; }
}
