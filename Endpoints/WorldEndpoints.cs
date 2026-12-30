using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Tilesy.Data;
using Tilesy.Models;
using Tilesy.Models.DTOs.World;

namespace Tilesy.Endpoints;

public static class WorldEndpoints
{
    public static void MapWorldEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api").RequireAuthorization();

        group.MapGet("/world", async (ApplicationDbContext db) =>
        {
            var place = await db.Places.AsNoTracking().SingleOrDefaultAsync();
            var regions = await db.Regions.AsNoTracking().OrderBy(r => r.Position).ToListAsync();
            var projects = await db.Projects.AsNoTracking().OrderBy(p => p.Position)
                .Include(p => p.Activity)
                .Include(p => p.Decisions.Where(d => d.ResolvedAt == null).OrderBy(d => d.Id))
                .ToListAsync();

            return new WorldDto(
                Milliseconds(projects.Max(p => p.Activity?.ScannedAt)),
                place == null ? null : new PlaceDto(place.Latitude, place.Longitude),
                await db.IgnoredFolders.Select(f => f.Name).OrderBy(n => n).ToListAsync(),
                [.. regions.Select(r => new RegionDto(r.Id, r.Name, r.X, r.Z, r.Color, r.Style, r.Group))],
                [.. projects.Select(p => new ProjectDto(
                    p.Id, p.Name, p.RegionId, p.Col, p.Row, p.Paths, p.Private, p.About, p.Why, p.Recent, p.RecentAt, p.Landmark,
                    [.. p.Decisions.Select(d => new DecisionDto(d.Id, d.Question, d.Options, d.Source))],
                    p.Activity is { } a ? new ActivityDto(a.Files, a.Commits, Milliseconds(a.LastActive), a.Log, a.Waiting) : null))]);
        });

        // Fyller en tom databas. Skriver aldrig över en karta som redan finns.
        group.MapPost("/world", async (WorldDto world, ApplicationDbContext db) =>
        {
            if (await db.Regions.AnyAsync()) return Results.Conflict("Databasen innehåller redan en karta.");

            if (world.Place is { } place) db.Places.Add(new Place { Latitude = place.Latitude, Longitude = place.Longitude });
            db.IgnoredFolders.AddRange(world.Ignore.Select(name => new IgnoredFolder { Name = name }));
            db.Regions.AddRange(world.Regions.Select((r, i) => new Region
            {
                Id = r.Id, Position = i, Name = r.Name, X = r.X, Z = r.Z, Color = r.Color, Style = r.Style, Group = r.Group,
            }));
            db.Projects.AddRange(world.Projects.Select((p, i) => new Project
            {
                Id = p.Id, Position = i, RegionId = p.Region, Name = p.Name, Col = p.Col, Row = p.Row, Paths = p.Paths, Private = p.Private,
                About = p.About, Why = p.Why, Recent = p.Recent, RecentAt = p.RecentAt, Landmark = p.Landmark,
                Decisions = [.. p.Decisions.Select(d => new Decision { Question = d.Question, Options = d.Options, Source = d.Source, CreatedAt = DateTime.UtcNow })],
            }));
            await db.SaveChangesAsync();
            return Results.NoContent();
        });

        // Resultatet av en skanning, per projekt-id. Okända projekt hoppas över.
        group.MapPut("/activity", async (Dictionary<string, ActivityDto> scan, ApplicationDbContext db) =>
        {
            var now = DateTime.UtcNow;
            foreach (var project in await db.Projects.Include(p => p.Activity).Where(p => scan.Keys.Contains(p.Id)).ToListAsync())
            {
                var seen = scan[project.Id];
                var activity = project.Activity ??= new ProjectActivity { ProjectId = project.Id };
                activity.Files = seen.Files;
                activity.Commits = project.Private ? 0 : seen.Commits;
                activity.LastActive = seen.LastActive is { } ms ? DateTimeOffset.FromUnixTimeMilliseconds(ms).UtcDateTime : null;
                activity.Log = project.Private ? JsonSerializer.SerializeToElement(Array.Empty<object>()) : seen.Log;
                activity.Waiting = project.Private ? [] : seen.Waiting;
                activity.ScannedAt = now;
            }
            await db.SaveChangesAsync();
            return Results.NoContent();
        });
    }

    private static long? Milliseconds(DateTime? time) => time is { } t ? new DateTimeOffset(t).ToUnixTimeMilliseconds() : null;
}
