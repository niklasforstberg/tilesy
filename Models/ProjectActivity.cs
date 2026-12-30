using System.Text.Json;

namespace Tilesy.Models;

// Det skanningen ser i projektmapparna. Skrivs över varje gång.
public class ProjectActivity
{
    public required string ProjectId { get; set; }
    public int Files { get; set; }
    public int Commits { get; set; }
    public DateTime? LastActive { get; set; }
    public JsonElement Log { get; set; }
    public List<string> Waiting { get; set; } = [];
    public DateTime ScannedAt { get; set; }
}
