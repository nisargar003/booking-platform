using System.Text.RegularExpressions;
using Npgsql;

namespace Booking.Api.Data;

/// <summary>
/// Runs the numbered SQL files in db/migrations that this database hasn't had yet, in order,
/// and records them in schema_migrations. Either all pending files apply or none do, so they
/// must not contain BEGIN, COMMIT or statements that can't run in a transaction.
/// </summary>
public static partial class Migrator
{
    /// <summary>The schema that databases created before this class existed already have.</summary>
    private const string Baseline = "001_schema.sql";

    [GeneratedRegex(@"^\d{3}_\w+\.sql$")]
    private static partial Regex ScriptName();

    /// <returns>The names of the files that were run.</returns>
    public static async Task<IReadOnlyList<string>> ApplyAsync(string connectionString, string folder)
    {
        var scripts = Directory.GetFiles(folder, "*.sql")
            .Select(path => (Name: Path.GetFileName(path), Path: path))
            .OrderBy(s => s.Name, StringComparer.Ordinal)
            .ToList();

        if (scripts.Count == 0)
            throw new InvalidOperationException($"No SQL files in {folder}.");
        if (scripts.Find(s => !ScriptName().IsMatch(s.Name)) is { Name: { } bad })
            throw new InvalidOperationException($"{bad} must be named like 002_add_phone.sql.");
        if (scripts.GroupBy(s => s.Name[..3]).FirstOrDefault(g => g.Count() > 1) is { } twins)
            throw new InvalidOperationException($"More than one file is numbered {twins.Key}.");

        await using var connection = new NpgsqlConnection(connectionString);
        await connection.OpenAsync();
        await using var tx = await connection.BeginTransactionAsync();

        // Held until commit, so two copies of the API starting together take turns.
        await Execute("SELECT pg_advisory_xact_lock(hashtext('schema_migrations'))");
        await Execute("""
            CREATE TABLE IF NOT EXISTS schema_migrations (
                name       text PRIMARY KEY,
                applied_at timestamptz NOT NULL DEFAULT now())
            """);

        var applied = new HashSet<string>();
        await using (var query = new NpgsqlCommand("SELECT name FROM schema_migrations", connection, tx))
        await using (var reader = await query.ExecuteReaderAsync())
            while (await reader.ReadAsync()) applied.Add(reader.GetString(0));

        if (applied.Count == 0 && await Scalar("SELECT to_regclass('users') IS NOT NULL") is true)
        {
            await Record(Baseline);
            applied.Add(Baseline);
        }

        var ran = new List<string>();
        foreach (var (name, path) in scripts.Where(s => !applied.Contains(s.Name)))
        {
            try
            {
                await Execute(await File.ReadAllTextAsync(path));
            }
            catch (PostgresException e)
            {
                throw new InvalidOperationException($"{name} failed: {e.MessageText}", e);
            }
            await Record(name);
            ran.Add(name);
        }

        await tx.CommitAsync();
        return ran;

        async Task Execute(string sql)
        {
            await using var command = new NpgsqlCommand(sql, connection, tx);
            await command.ExecuteNonQueryAsync();
        }

        async Task<object?> Scalar(string sql)
        {
            await using var command = new NpgsqlCommand(sql, connection, tx);
            return await command.ExecuteScalarAsync();
        }

        async Task Record(string name)
        {
            await using var command = new NpgsqlCommand("INSERT INTO schema_migrations (name) VALUES ($1)", connection, tx)
            {
                Parameters = { new NpgsqlParameter { Value = name } }
            };
            await command.ExecuteNonQueryAsync();
        }
    }
}
