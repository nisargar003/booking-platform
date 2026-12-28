using Booking.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace Booking.Api.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<User> Users => Set<User>();
    public DbSet<Provider> Providers => Set<Provider>();
    public DbSet<AvailabilityRule> AvailabilityRules => Set<AvailabilityRule>();
    public DbSet<Appointment> Appointments => Set<Appointment>();

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.Entity<User>().ToTable("users");
        b.Entity<Provider>().HasOne<User>().WithOne().HasForeignKey<Provider>(p => p.UserId);
        b.Entity<Provider>().ToTable("providers");
        b.Entity<Appointment>().ToTable("bookings");
        b.Entity<AvailabilityRule>(e =>
        {
            e.ToTable("availability");
            e.Property(a => a.DayOfWeek).HasConversion<short>();
        });
    }

    /// <summary>
    /// Locks a provider until the current transaction ends, so changes to one
    /// provider's bookings or availability happen one at a time.
    /// </summary>
    public Task LockProviderAsync(Guid providerId) =>
        Database.ExecuteSqlAsync($"SELECT 1 FROM providers WHERE id = {providerId} FOR UPDATE");
}
