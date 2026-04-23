# Security Guard Backend

Backend API for the React Native security app.

## Stack

- Node + Express
- SQLite via `better-sqlite3`
- JWT auth
- `bcryptjs` password hashing

## Local development

Default local config:

- Port: `4000`
- Base URL: `http://127.0.0.1:4000`
- Database file: `backend/dev.db`

Seeded users:

- Admin: `admin` / `admin123`
- Guard: `guard` / `guard123`

Run locally:

```bash
npm.cmd install
npm.cmd run typecheck
npm.cmd run build
npm.cmd run start
```

For live development:

```bash
npm.cmd run dev
```

## Environment variables

Copy `backend/.env.example` to `backend/.env` for local use.

Supported variables:

- `JWT_SECRET`
- `PORT`
- `DATABASE_URL`
- `DATA_DIR`

Database path resolution works like this:

1. If `DATABASE_URL` is set, it is used directly.
2. Otherwise, if `DATA_DIR` is set, the backend uses `file:<DATA_DIR>/security-guard.db`.
3. Otherwise, local development falls back to `file:./dev.db`.

This makes the backend easy to run on hosts that provide a persistent mounted disk.

## Docker deployment

A portable Docker image definition is included in `backend/Dockerfile`.

Build locally:

```bash
docker build -t security-guard-backend ./backend
```

Run locally with a mounted data folder:

```bash
docker run --rm -p 4000:4000 -e JWT_SECRET=replace-me -e DATA_DIR=/data -v ${PWD}/backend-data:/data security-guard-backend
```

## Render

A Render Blueprint is included at `render.yaml`.

It configures:

- a Docker web service
- health check at `/health`
- a persistent disk mounted at `/var/data`
- `DATA_DIR=/var/data`
- `JWT_SECRET` as a required secret value

Steps:

1. Push the repo to GitHub.
2. In Render, create a Blueprint from the repo.
3. When prompted, set `JWT_SECRET`.
4. Deploy.

The SQLite database will be stored on the attached Render disk.

## Railway

Railway can use the included `backend/Dockerfile` directly.

Recommended setup:

1. Create a new Railway project from this repo.
2. Point the service at the `backend/` directory or Dockerfile.
3. Add a Volume mounted at `/data`.
4. Set `JWT_SECRET`.
5. Set `DATA_DIR=/data`.

You can also use Railway's provided `RAILWAY_VOLUME_MOUNT_PATH`, but setting `DATA_DIR=/data` explicitly keeps the setup simple.

## Fly.io

A starter Fly config is included at `backend/fly.toml`.

Before deploying:

1. Change the `app` name in `backend/fly.toml` if needed.
2. Create a volume named `security_guard_data`.
3. Set the JWT secret.

Typical flow:

```bash
cd backend
fly auth login
fly launch --no-deploy
fly volumes create security_guard_data --size 1
fly secrets set JWT_SECRET=replace-me
fly deploy
```

The Fly config mounts the volume at `/data` and sets `DATA_DIR=/data`.

## API endpoints

- `GET /health`
- `POST /auth/login`
- `GET /auth/me`
- `GET /audit-logs` admin only
- `GET /users` admin only
- `POST /users` admin only
- `GET /events`
- `POST /events` admin only
- `POST /events/:eventId/guests` admin and guard
- `POST /events/:eventId/guests/import` admin only
- `PATCH /events/:eventId/guests/:guestId/arrival`

## Audit trail

The backend records an audit trail for key actions, including:

- successful and failed login attempts
- account creation
- event creation
- manual guest addition
- guest import
- arrival and un-arrival updates

Admins can query logs with:

```bash
GET /audit-logs
GET /audit-logs?limit=50
GET /audit-logs?entityType=EVENT&entityId=<event-id>
```

## Notes

- The database schema is created automatically on server startup.
- Default users and the sample event are seeded automatically if missing.
- For a real APK build, point the mobile app to your deployed backend URL with `EXPO_PUBLIC_API_BASE_URL` before building.