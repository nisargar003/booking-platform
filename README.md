# Booking Platform

Appointment booking app: React + TypeScript frontend with an ASP.NET Core API and PostgreSQL.

- **Customers** search for providers, book a free slot, and view or cancel their bookings.
- **Providers** create and edit a business profile, set weekly hours, and view or cancel bookings in their schedule.

## Project layout

| Path | Contents |
| --- | --- |
| `api-spec/openapi.yaml` | API contract, the source of truth for both sides |
| `backend-dotnet/Booking.Api` | ASP.NET Core API |
| `backend-dotnet/Booking.Api.Tests` | API tests |
| `db/migrations` | Database schema, as numbered SQL files |
| `frontend` | React app |

## What you need

- .NET 10 SDK
- Node.js 24.15 or later (24.x)
- Docker Desktop, running

## First-time setup

Run these in PowerShell from the repository root.

1. Start the database. The API creates the tables when it first runs.

   ```powershell
   docker compose up -d
   ```

2. Save the API's connection string and token signing key in .NET user secrets, which stay on your PC and out of git.

   ```powershell
   dotnet user-secrets set "ConnectionStrings:Default" "Host=localhost;Port=5432;Database=booking;Username=booking;Password=booking_dev_pw" --project backend-dotnet/Booking.Api
   dotnet user-secrets set "Jwt:Key" "$([guid]::NewGuid())$([guid]::NewGuid())" --project backend-dotnet/Booking.Api
   ```

   The password is the local development one from `docker-compose.yml`. Changing `Jwt:Key` later logs everyone out.

3. Install the frontend packages.

   ```powershell
   npm --prefix frontend ci
   ```

## Run it

Start the database if it isn't running (`docker compose up -d`), then use two terminals.

API, at http://localhost:5080:

```powershell
dotnet run --project backend-dotnet/Booking.Api --launch-profile http
```

Frontend, at http://localhost:5173:

```powershell
npm --prefix frontend run dev
```

Open http://localhost:5173 and register as a provider to add a business and its hours. Then register as a customer, with a different email, to book a slot.

Press `Ctrl+C` in each terminal to stop them. `docker compose stop` stops the database and keeps its data.

To call the API directly, open `backend-dotnet/Booking.Api/Booking.Api.http` in Visual Studio.

## Tests

API tests need Docker running. They use their own temporary database, not your local one.

```powershell
dotnet test backend-dotnet/Booking.Api.Tests
```

Frontend tests need neither the API nor the database.

```powershell
npm --prefix frontend test
```

Type-check and build the frontend for production:

```powershell
npm --prefix frontend run build
```

## Deploying

The `Dockerfile` builds one container that serves both the app and the API on port 8080. Nothing is deployed automatically.

```powershell
docker build -t booking-platform .
```

On the server:

1. Set `ConnectionStrings__Default` and `Jwt__Key` in the host's secret settings, with new values (two underscores stand for `:`).
2. Before each new version, update the database: run the container with the argument `migrate`.
3. Put HTTPS in front of the container, and have the host check `/health`, which answers `503` if the database is unreachable.

Before going live behind a proxy, the API still needs to be told to read visitors' real IP addresses, or everyone shares one login limit.

GitHub runs the tests and builds the container on every push to `main` and on pull requests.

## Making changes

**API:** update `api-spec/openapi.yaml` first, then regenerate the frontend's types:

```powershell
npm --prefix frontend run generate:api
```

**Database:** to change the schema, add the next numbered file to `db/migrations`, such as `002_add_phone.sql`, then restart the API. It runs each new file once and keeps your data.

- Never edit or renumber a file that has already run; add a new one.
- Don't put `BEGIN` or `COMMIT` in a file. All new files apply together, or none do.
- Update the classes in `Booking.Api/Models` to match.

On your PC this happens whenever the API starts. On a server, run the published app with `migrate` before starting the new version:

```powershell
dotnet Booking.Api.dll migrate
```

To start again with an empty database, run the commands below. **They permanently delete all local data.**

```powershell
docker compose down -v
docker compose up -d
```

## Settings

| Setting | Used by | Default |
| --- | --- | --- |
| `ConnectionStrings:Default` | API | None, required |
| `Jwt:Key` | API | None, required; at least 32 characters |
| `Cors:Origins` | API | `http://localhost:5173` |
| `RateLimits:AuthPerMinute` | API | 10 logins and registrations a minute from each IP address |
| `RateLimits:FailedLogins` | API | 10 wrong passwords for one email, then logins pause |
| `RateLimits:LockoutSeconds` | API | 900 |
| `VITE_API_URL` | Frontend | `http://localhost:5080/api` |

## Common problems

- **The API can't connect to the database:** check that Docker Desktop is running, then run `docker compose up -d`.
- **Port 5432, 5080 or 5173 is in use:** stop the other program using it. The frontend won't switch ports, because the API only accepts requests from 5173.
- **"Too many attempts":** wait the time shown. Restarting the API also clears it.
- **You're asked to log in again:** logins last two hours.
