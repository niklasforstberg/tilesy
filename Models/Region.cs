namespace Tilesy.Models;

public class Region
{
    public required string Id { get; set; }
    public int Position { get; set; }
    public required string Name { get; set; }
    public double X { get; set; }
    public double Z { get; set; }
    public required string Color { get; set; }
    /// <summary>Vilken arkitektur klienten ritar, till exempel "houses".</summary>
    public required string Style { get; set; }
    public string? Group { get; set; }
}
