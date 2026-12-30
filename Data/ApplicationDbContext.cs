using Microsoft.EntityFrameworkCore;
using Tilesy.Models;

namespace Tilesy.Data;

public class ApplicationDbContext(DbContextOptions<ApplicationDbContext> options) : DbContext(options)
{
    public DbSet<User> Users { get; set; }
    public DbSet<ApiToken> ApiTokens { get; set; }
    public DbSet<Region> Regions { get; set; }
    public DbSet<Project> Projects { get; set; }
    public DbSet<Decision> Decisions { get; set; }
    public DbSet<ProjectActivity> ProjectActivities { get; set; }
    public DbSet<IgnoredFolder> IgnoredFolders { get; set; }
    public DbSet<Place> Places { get; set; }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<User>().HasIndex(u => u.Email).IsUnique();

        modelBuilder.Entity<ApiToken>(entity =>
        {
            entity.HasIndex(t => t.TokenHash).IsUnique();
            entity.Property(t => t.TokenHash).HasMaxLength(64);
            entity.Property(t => t.Name).HasMaxLength(100);
        });

        modelBuilder.Entity<Project>(entity =>
        {
            entity.HasOne(p => p.Region).WithMany().HasForeignKey(p => p.RegionId).OnDelete(DeleteBehavior.Restrict);
            // Två projekt kan aldrig ligga på samma ruta.
            entity.HasIndex(p => new { p.RegionId, p.Col, p.Row }).IsUnique();
            entity.Property(p => p.Landmark).HasColumnType("jsonb");
            entity.HasMany(p => p.Decisions).WithOne().HasForeignKey(d => d.ProjectId);
            entity.HasOne(p => p.Activity).WithOne().HasForeignKey<ProjectActivity>(a => a.ProjectId);
        });

        modelBuilder.Entity<ProjectActivity>(entity =>
        {
            entity.HasKey(a => a.ProjectId);
            entity.Property(a => a.Log).HasColumnType("jsonb");
        });

        modelBuilder.Entity<IgnoredFolder>().HasKey(f => f.Name);
    }
}
