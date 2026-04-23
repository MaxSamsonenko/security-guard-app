# Security Guard App MVP

An Expo + React Native starter for a security team workflow centered on guest lists and gate verification.

## What is included

- Role-based login flow with `ADMIN` and `GUARD`
- Admin account management for creating additional users
- Event creation with name, date, and time
- Guest list import from multiline text, comma-separated rows, or tab-separated rows
- Manual guest entry for a selected event
- Guard-facing event roster with guest search and arrival verification
- Local persistence with Async Storage for accounts, events, and check-ins
- Seeded demo credentials and sample event data

## Demo credentials

- Admin: `admin` / `admin123`
- Guard: `guard` / `guard123`

## Run locally

```bash
npm install
npx expo start
```

If PowerShell blocks `npm`, use `npm.cmd install` and `npx.cmd expo start`.

## Backend

The project now includes a local backend in `backend/` with:

- Express REST API
- SQLite persistence via `better-sqlite3`
- JWT-based login
- Hashed passwords with `bcryptjs`
- Backend audit logging for auth and operational actions
- Seeded `admin` and `guard` accounts plus a sample event

Helpful commands from the project root:

```bash
npm run backend:typecheck
npm run backend:build
npm run backend:start
```

Backend default URL: `http://127.0.0.1:4000`

For Expo device or emulator access, the app can be pointed at another backend URL
with:

```bash
EXPO_PUBLIC_API_BASE_URL=http://YOUR-IP:4000
```

## Current MVP scope

This version stores its local data with Async Storage, so created accounts,
events, imported guests, and arrival check-ins survive app reloads on the same
device. The mobile app is now wired to the local backend service for auth,
accounts, events, guests, and arrival updates. Auth is hashed and token-based on
the backend, but there is still no remote deployment, encrypted device secret
storage, or multi-device sync.

## Verification

The current project was verified with:

```bash
npm.cmd run typecheck
npx.cmd expo export --platform android --output-dir dist-check
npm.cmd --prefix backend run typecheck
npm.cmd --prefix backend run build
```

## Recommended next steps

1. Move auth and event data into a real backend.
2. Replace plain-text demo passwords with secure authentication.
3. Add event-level permissions, audit logging, and offline sync.
4. Support CSV file picking instead of text-area import only.
