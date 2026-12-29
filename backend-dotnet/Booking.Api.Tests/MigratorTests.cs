using Booking.Api.Data;
using Npgsql;

namespace Booking.Api.Tests;

[Collection("api")]
public sealed class MigratorTests(ApiFixture api) : IDisposable
{
    private const string AddUser =
        "INSERT INTO users (email, password_hash, full_name, role) VALUES ('a@example.test', 'x', 'A', 'customer')";

    private static readonly string RealScripts = Path.Combine(AppContext.BaseDirectory, "db");
    private readonly string _folder = Directory.CreateTempSubdirectory("migrations").FullName;

    public void Dispose() => Directory.Delete(_folder, recursive: true);

    private void Script(string name, string sql) => File.WriteAllText(Path.Combine(_folder, name), sql);

    private void CopyRealSchema() =>
        File.Copy(Path.Combine(RealScripts, "001_schema.sql"), Path.Combine(_folder, "001_schema.sql"));

    private static async Task<object?> Sql(string connectionString, string sql)
    {
        await using var connection = new NpgsqlConnection(connectionString);
        await connection.OpenAsync();
        await using var command = new NpgsqlCommand(sql, connection);
        return await command.ExecuteScalarAsync();
    }

    [Fact]
    public async Task Each_file_runs_once_and_later_ones_keep_the_data()
    {
        var db = await api.CreateEmptyDatabase();
        CopyRealSchema();
        Assert.Equal(["001_schema.sql"], await Migrator.ApplyAsync(db, _folder));
        await Sql(db, AddUser);

        Script("002_add_phone.sql", "ALTER TABLE users ADD COLUMN phone text; UPDATE users SET phone = 'none';");
        Assert.Equal(["002_add_phone.sql"], await Migrator.ApplyAsync(db, _folder));
        Assert.Empty(await Migrator.ApplyAsync(db, _folder));
        Assert.Equal("none", await Sql(db, "SELECT phone FROM users"));
    }

    [Fact]
    public async Task A_database_from_before_tracking_keeps_its_data()
    {
        var db = await api.CreateEmptyDatabase();
        // How Docker used to create it: the schema, with no record of it.
        await Sql(db, await File.ReadAllTextAsync(Path.Combine(RealScripts, "001_schema.sql")));
        await Sql(db, AddUser);

        CopyRealSchema();
        Script("002_add_phone.sql", "ALTER TABLE users ADD COLUMN phone text");
        Assert.Equal(["002_add_phone.sql"], await Migrator.ApplyAsync(db, _folder));
        Assert.Equal(1L, await Sql(db, "SELECT count(*) FROM users"));
        Assert.Equal(2L, await Sql(db, "SELECT count(*) FROM schema_migrations"));
    }

    [Fact]
    public async Task A_failing_file_leaves_the_database_as_it_was()
    {
        var db = await api.CreateEmptyDatabase();
        CopyRealSchema();
        await Migrator.ApplyAsync(db, _folder);

        Script("002_add_phone.sql", "ALTER TABLE users ADD COLUMN phone text");
        Script("003_broken.sql", "DROP TABLE bookings; SELECT * FROM missing;");
        var error = await Assert.ThrowsAsync<InvalidOperationException>(() => Migrator.ApplyAsync(db, _folder));

        Assert.StartsWith("003_broken.sql failed:", error.Message);
        Assert.Equal(1L, await Sql(db, "SELECT count(*) FROM schema_migrations"));
        Assert.Equal(0L, await Sql(db, "SELECT count(*) FROM bookings"));
        Assert.Equal(0L, await Sql(db,
            "SELECT count(*) FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'phone'"));
    }

    [Fact]
    public async Task Runs_at_the_same_time_apply_each_file_once()
    {
        var db = await api.CreateEmptyDatabase();
        CopyRealSchema();

        var runs = await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => Migrator.ApplyAsync(db, _folder)));

        Assert.Single(runs.SelectMany(r => r));
    }

    [Theory]
    [InlineData("add_phone.sql")]
    [InlineData("001_again.sql")]
    public async Task Badly_numbered_files_are_refused(string name)
    {
        CopyRealSchema();
        Script(name, "SELECT 1");

        // Refused before anything connects, so the address is never used.
        await Assert.ThrowsAsync<InvalidOperationException>(
            () => Migrator.ApplyAsync("Host=nowhere.invalid", _folder));
    }
}
