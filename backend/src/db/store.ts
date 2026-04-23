import Database from "better-sqlite3";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { env } from "../config/env.js";
import { hashPassword } from "../lib/auth.js";

type Role = "ADMIN" | "GUARD";
type GuestStatus = "PENDING" | "ARRIVED";

interface UserRow {
  id: string;
  full_name: string;
  first_name: string;
  last_name: string;
  username: string;
  password_hash: string;
  phone: string | null;
  email: string | null;
  is_active: number;
  role: Role;
  created_at: string;
  updated_at: string;
}

interface EventRow {
  id: string;
  name: string;
  starts_at: string;
  created_at: string;
  updated_at: string;
  created_by_id: string;
  creator_full_name: string;
  creator_first_name: string;
  creator_last_name: string;
  creator_username: string;
  creator_phone: string | null;
  creator_email: string | null;
  creator_is_active: number;
  creator_role: Role;
  creator_created_at: string;
  creator_updated_at: string;
}

interface GuestRow {
  id: string;
  uid: string;
  first_name: string;
  last_name: string;
  full_name: string;
  department: string;
  role_title: string;
  mobile_number: string | null;
  status: GuestStatus;
  checked_in_at: string | null;
  created_at: string;
  updated_at: string;
  event_id: string;
}

interface AuditLogRow {
  id: string;
  actor_user_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  summary: string;
  metadata_json: string;
  created_at: string;
  actor_full_name: string | null;
  actor_first_name: string | null;
  actor_last_name: string | null;
  actor_username: string | null;
  actor_phone: string | null;
  actor_email: string | null;
  actor_is_active: number | null;
  actor_role: Role | null;
  actor_created_at: string | null;
  actor_updated_at: string | null;
}

export interface PublicUser {
  id: string;
  firstName: string;
  lastName: string;
  fullName: string;
  username: string;
  phone: string | null;
  email: string | null;
  isActive: boolean;
  role: Role;
  createdAt: string;
  updatedAt: string;
}

export interface StoredUser extends PublicUser {
  passwordHash: string;
}

export interface GuestDto {
  id: string;
  uid: string;
  firstName: string;
  lastName: string;
  fullName: string;
  department: string;
  roleTitle: string;
  mobileNumber: string | null;
  status: GuestStatus;
  checkedInAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EventDto {
  id: string;
  name: string;
  startsAt: string;
  createdAt: string;
  updatedAt: string;
  createdById: string;
  createdBy: PublicUser;
  guests: GuestDto[];
}

export interface AuditLogDto {
  id: string;
  actorUserId: string | null;
  actor: PublicUser | null;
  action: string;
  entityType: string;
  entityId: string | null;
  summary: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

const resolveSqlitePath = (databaseUrl: string) => {
  if (!databaseUrl.startsWith("file:")) {
    throw new Error("DATABASE_URL must use SQLite file: format.");
  }

  const rawPath = databaseUrl.slice("file:".length);
  const resolvedPath = path.isAbsolute(rawPath)
    ? rawPath
    : path.resolve(process.cwd(), rawPath);

  fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
  return resolvedPath;
};

const db = new Database(resolveSqlitePath(env.DATABASE_URL));

db.pragma("foreign_keys = ON");
db.pragma("journal_mode = WAL");

const hasColumn = (tableName: string, columnName: string) => {
  const columns = db.prepare(`PRAGMA table_info(${tableName})`).all() as Array<{
    name: string;
  }>;

  return columns.some((column) => column.name === columnName);
};

const mapPublicUser = (row: UserRow): PublicUser => ({
  id: row.id,
  firstName: row.first_name,
  lastName: row.last_name,
  fullName: row.full_name,
  username: row.username,
  phone: row.phone,
  email: row.email,
  isActive: Boolean(row.is_active),
  role: row.role,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const mapStoredUser = (row: UserRow): StoredUser => ({
  ...mapPublicUser(row),
  passwordHash: row.password_hash,
});

const mapGuest = (row: GuestRow): GuestDto => ({
  id: row.id,
  uid: row.uid,
  firstName: row.first_name,
  lastName: row.last_name,
  fullName: row.full_name,
  department: row.department,
  roleTitle: row.role_title,
  mobileNumber: row.mobile_number,
  status: row.status,
  checkedInAt: row.checked_in_at,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const buildEvent = (eventRow: EventRow, guests: GuestDto[]): EventDto => ({
  id: eventRow.id,
  name: eventRow.name,
  startsAt: eventRow.starts_at,
  createdAt: eventRow.created_at,
  updatedAt: eventRow.updated_at,
  createdById: eventRow.created_by_id,
  createdBy: {
    id: eventRow.created_by_id,
    firstName: eventRow.creator_first_name,
    lastName: eventRow.creator_last_name,
    fullName: eventRow.creator_full_name,
    username: eventRow.creator_username,
    phone: eventRow.creator_phone,
    email: eventRow.creator_email,
    isActive: Boolean(eventRow.creator_is_active),
    role: eventRow.creator_role,
    createdAt: eventRow.creator_created_at,
    updatedAt: eventRow.creator_updated_at,
  },
  guests,
});

const mapAuditLog = (row: AuditLogRow): AuditLogDto => ({
  id: row.id,
  actorUserId: row.actor_user_id,
  actor:
    row.actor_user_id && row.actor_full_name && row.actor_username && row.actor_role && row.actor_created_at && row.actor_updated_at
      ? {
          id: row.actor_user_id,
          firstName: row.actor_first_name ?? "",
          lastName: row.actor_last_name ?? "",
          fullName: row.actor_full_name,
          username: row.actor_username,
          phone: row.actor_phone,
          email: row.actor_email,
          isActive: Boolean(row.actor_is_active),
          role: row.actor_role,
          createdAt: row.actor_created_at,
          updatedAt: row.actor_updated_at,
        }
      : null,
  action: row.action,
  entityType: row.entity_type,
  entityId: row.entity_id,
  summary: row.summary,
  metadata: JSON.parse(row.metadata_json) as Record<string, unknown>,
  createdAt: row.created_at,
});

const ensureSchema = () => {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      first_name TEXT NOT NULL DEFAULT '',
      last_name TEXT NOT NULL DEFAULT '',
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      phone TEXT,
      email TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      role TEXT NOT NULL CHECK (role IN ('ADMIN', 'GUARD')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      starts_at TEXT NOT NULL,
      created_by_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (created_by_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS guests (
      id TEXT PRIMARY KEY,
      uid TEXT NOT NULL UNIQUE,
      first_name TEXT NOT NULL DEFAULT '',
      last_name TEXT NOT NULL DEFAULT '',
      full_name TEXT NOT NULL,
      department TEXT NOT NULL DEFAULT '',
      role_title TEXT NOT NULL DEFAULT '',
      mobile_number TEXT,
      status TEXT NOT NULL CHECK (status IN ('PENDING', 'ARRIVED')) DEFAULT 'PENDING',
      checked_in_at TEXT,
      event_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_user_id TEXT,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      summary TEXT NOT NULL,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS users_username_nocase
      ON users(username COLLATE NOCASE);

    CREATE UNIQUE INDEX IF NOT EXISTS guests_event_name_nocase
      ON guests(event_id, full_name COLLATE NOCASE);

    CREATE INDEX IF NOT EXISTS events_starts_at_idx ON events(starts_at);
    CREATE INDEX IF NOT EXISTS guests_event_id_idx ON guests(event_id);
    CREATE INDEX IF NOT EXISTS audit_logs_created_at_idx ON audit_logs(created_at DESC);
    CREATE INDEX IF NOT EXISTS audit_logs_entity_idx ON audit_logs(entity_type, entity_id);
  `);

  if (!hasColumn("users", "first_name")) {
    db.exec("ALTER TABLE users ADD COLUMN first_name TEXT NOT NULL DEFAULT '';");
  }

  if (!hasColumn("users", "last_name")) {
    db.exec("ALTER TABLE users ADD COLUMN last_name TEXT NOT NULL DEFAULT '';");
  }

  if (!hasColumn("users", "phone")) {
    db.exec("ALTER TABLE users ADD COLUMN phone TEXT;");
  }

  if (!hasColumn("users", "email")) {
    db.exec("ALTER TABLE users ADD COLUMN email TEXT;");
  }

  if (!hasColumn("users", "is_active")) {
    db.exec("ALTER TABLE users ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1;");
  }

  if (!hasColumn("guests", "uid")) {
    db.exec("ALTER TABLE guests ADD COLUMN uid TEXT;");
  }

  if (!hasColumn("guests", "first_name")) {
    db.exec("ALTER TABLE guests ADD COLUMN first_name TEXT NOT NULL DEFAULT '';");
  }

  if (!hasColumn("guests", "last_name")) {
    db.exec("ALTER TABLE guests ADD COLUMN last_name TEXT NOT NULL DEFAULT '';");
  }

  if (!hasColumn("guests", "department")) {
    db.exec("ALTER TABLE guests ADD COLUMN department TEXT NOT NULL DEFAULT '';");
  }

  if (!hasColumn("guests", "role_title")) {
    db.exec("ALTER TABLE guests ADD COLUMN role_title TEXT NOT NULL DEFAULT '';");
  }

  if (!hasColumn("guests", "mobile_number")) {
    db.exec("ALTER TABLE guests ADD COLUMN mobile_number TEXT;");
  }

  const guestRows = db.prepare("SELECT id, full_name, uid, first_name, last_name FROM guests").all() as Array<{
    id: string;
    full_name: string;
    uid?: string | null;
    first_name?: string;
    last_name?: string;
  }>;

  const backfillGuest = db.prepare(
    `
      UPDATE guests
      SET uid = ?, first_name = ?, last_name = ?
      WHERE id = ?
    `
  );

  for (const guest of guestRows) {
    const parts = guest.full_name.trim().split(/\s+/).filter(Boolean);
    const firstName = guest.first_name?.trim() || parts[0] || "Guest";
    const lastName = guest.last_name?.trim() || parts.slice(1).join(" ");
    const uid = guest.uid?.trim() || randomUUID().slice(0, 8).toUpperCase();
    backfillGuest.run(uid, firstName, lastName, guest.id);
  }

  db.exec("CREATE UNIQUE INDEX IF NOT EXISTS guests_uid_idx ON guests(uid);");
};

const seedDefaults = async () => {
  const now = new Date().toISOString();
  const adminPasswordHash = await hashPassword("admin123");
  const guardPasswordHash = await hashPassword("guard123");

  db.prepare(
    `
      INSERT INTO users (id, full_name, username, password_hash, role, created_at, updated_at)
      VALUES (@id, @fullName, @username, @passwordHash, @role, @createdAt, @updatedAt)
      ON CONFLICT(username) DO UPDATE SET
        full_name = excluded.full_name,
        password_hash = excluded.password_hash,
        role = excluded.role,
        updated_at = excluded.updated_at
    `
  ).run({
    id: "user-admin",
    fullName: "Operations Admin",
    username: "admin",
    passwordHash: adminPasswordHash,
    role: "ADMIN",
    createdAt: now,
    updatedAt: now,
  });

  db.prepare(
    `
      UPDATE users
      SET
        first_name = @firstName,
        last_name = @lastName,
        phone = @phone,
        email = @email,
        is_active = 1,
        updated_at = @updatedAt
      WHERE username = @username
    `
  ).run({
    firstName: "Operations",
    lastName: "Admin",
    phone: null,
    email: null,
    updatedAt: now,
    username: "admin",
  });

  db.prepare(
    `
      INSERT INTO users (id, full_name, username, password_hash, role, created_at, updated_at)
      VALUES (@id, @fullName, @username, @passwordHash, @role, @createdAt, @updatedAt)
      ON CONFLICT(username) DO UPDATE SET
        full_name = excluded.full_name,
        password_hash = excluded.password_hash,
        role = excluded.role,
        updated_at = excluded.updated_at
    `
  ).run({
    id: "user-guard",
    fullName: "Front Gate Guard",
    username: "guard",
    passwordHash: guardPasswordHash,
    role: "GUARD",
    createdAt: now,
    updatedAt: now,
  });

  db.prepare(
    `
      UPDATE users
      SET
        first_name = @firstName,
        last_name = @lastName,
        phone = @phone,
        email = @email,
        is_active = 1,
        updated_at = @updatedAt
      WHERE username = @username
    `
  ).run({
    firstName: "Front Gate",
    lastName: "Guard",
    phone: null,
    email: null,
    updatedAt: now,
    username: "guard",
  });

  const sampleEventExists = db
    .prepare("SELECT id FROM events WHERE name = ?")
    .get("Vendor Security Briefing") as { id: string } | undefined;

  if (!sampleEventExists) {
    db.prepare(
      `
        INSERT INTO events (id, name, starts_at, created_by_id, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `
    ).run(
      "event-briefing",
      "Vendor Security Briefing",
      "2026-04-25T18:30:00.000Z",
      "user-admin",
      now,
      now
    );

    const insertGuest = db.prepare(
      `
        INSERT INTO guests (
          id, uid, first_name, last_name, full_name, department, role_title, mobile_number,
          status, checked_in_at, event_id, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `
    );

    insertGuest.run(
      "guest-1",
      "GST-000001",
      "Olivia",
      "Carter",
      "Olivia Carter",
      "Logistics",
      "Speaker",
      null,
      "PENDING",
      null,
      "event-briefing",
      now,
      now
    );
    insertGuest.run(
      "guest-2",
      "GST-000002",
      "Marcus",
      "Lee",
      "Marcus Lee",
      "Operations",
      "Systems Lead",
      null,
      "ARRIVED",
      "2026-04-20T08:45:00.000Z",
      "event-briefing",
      now,
      now
    );
    insertGuest.run(
      "guest-3",
      "GST-000003",
      "Priya",
      "Nair",
      "Priya Nair",
      "",
      "",
      null,
      "PENDING",
      null,
      "event-briefing",
      now,
      now
    );
  }
};

export const initializeDatabase = async () => {
  ensureSchema();
  await seedDefaults();
};

export const createAuditLog = (input: {
  actorUserId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  summary: string;
  metadata?: Record<string, unknown>;
}) => {
  const id = randomUUID();
  const now = new Date().toISOString();

  db.prepare(
    `
      INSERT INTO audit_logs (
        id, actor_user_id, action, entity_type, entity_id, summary, metadata_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `
  ).run(
    id,
    input.actorUserId ?? null,
    input.action,
    input.entityType,
    input.entityId ?? null,
    input.summary,
    JSON.stringify(input.metadata ?? {}),
    now
  );
};

export const listAuditLogs = (options?: { limit?: number; entityId?: string; entityType?: string }) => {
  const filters: string[] = [];
  const values: Array<string | number> = [];

  if (options?.entityType) {
    filters.push("l.entity_type = ?");
    values.push(options.entityType);
  }

  if (options?.entityId) {
    filters.push("l.entity_id = ?");
    values.push(options.entityId);
  }

  const whereClause = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
  const limit = options?.limit ?? 100;

  const rows = db
    .prepare(
      `
        SELECT
          l.id,
          l.actor_user_id,
          l.action,
          l.entity_type,
          l.entity_id,
          l.summary,
          l.metadata_json,
          l.created_at,
          u.full_name AS actor_full_name,
          u.first_name AS actor_first_name,
          u.last_name AS actor_last_name,
          u.username AS actor_username,
          u.phone AS actor_phone,
          u.email AS actor_email,
          u.is_active AS actor_is_active,
          u.role AS actor_role,
          u.created_at AS actor_created_at,
          u.updated_at AS actor_updated_at
        FROM audit_logs l
        LEFT JOIN users u ON u.id = l.actor_user_id
        ${whereClause}
        ORDER BY l.created_at DESC
        LIMIT ?
      `
    )
    .all(...values, limit) as AuditLogRow[];

  return rows.map(mapAuditLog);
};

export const getUserByUsername = (username: string): StoredUser | null => {
  const row = db
    .prepare(
      `
        SELECT
          id,
          full_name,
          first_name,
          last_name,
          username,
          password_hash,
          phone,
          email,
          is_active,
          role,
          created_at,
          updated_at
        FROM users
        WHERE username = ?
      `
    )
    .get(username.toLocaleLowerCase()) as UserRow | undefined;

  return row ? mapStoredUser(row) : null;
};

export const getUserById = (id: string): PublicUser | null => {
  const row = db
    .prepare(
      `
        SELECT
          id,
          full_name,
          first_name,
          last_name,
          username,
          password_hash,
          phone,
          email,
          is_active,
          role,
          created_at,
          updated_at
        FROM users
        WHERE id = ?
      `
    )
    .get(id) as UserRow | undefined;

  return row ? mapPublicUser(row) : null;
};

export const getStoredUserById = (id: string): StoredUser | null => {
  const row = db
    .prepare(
      `
        SELECT
          id,
          full_name,
          first_name,
          last_name,
          username,
          password_hash,
          phone,
          email,
          is_active,
          role,
          created_at,
          updated_at
        FROM users
        WHERE id = ?
      `
    )
    .get(id) as UserRow | undefined;

  return row ? mapStoredUser(row) : null;
};

export const listUsers = (): PublicUser[] => {
  const rows = db
    .prepare(
      `
        SELECT
          id,
          full_name,
          first_name,
          last_name,
          username,
          password_hash,
          phone,
          email,
          is_active,
          role,
          created_at,
          updated_at
        FROM users
        ORDER BY is_active DESC, created_at DESC
      `
    )
    .all() as UserRow[];

  return rows.map(mapPublicUser);
};

const sanitizeUsernamePart = (value: string) =>
  value
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .trim();

const generateUniqueUsername = (firstName: string, lastName: string) => {
  const base =
    `${sanitizeUsernamePart(firstName)}.${sanitizeUsernamePart(lastName)}`.replace(/^\.+|\.+$/g, "") ||
    `user${Date.now().toString().slice(-6)}`;

  let candidate = base;
  let counter = 1;

  while (
    db
      .prepare("SELECT id FROM users WHERE username = ?")
      .get(candidate) as { id: string } | undefined
  ) {
    counter += 1;
    candidate = `${base}${counter}`;
  }

  return candidate;
};

const generateTemporaryPassword = () =>
  `Guard${Math.random().toString(36).slice(2, 6).toUpperCase()}${Math.floor(Math.random() * 90 + 10)}`;

const generateGuestUid = () => {
  let candidate = "";

  do {
    candidate = `GST-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  } while (
    db.prepare("SELECT id FROM guests WHERE uid = ?").get(candidate) as
      | { id: string }
      | undefined
  );

  return candidate;
};

export const createUser = async (input: {
  firstName: string;
  lastName: string;
  phone?: string | null;
  email?: string | null;
  role: Role;
}): Promise<{ user: PublicUser; temporaryPassword: string }> => {
  const id = randomUUID();
  const now = new Date().toISOString();
  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  const fullName = `${firstName} ${lastName}`.trim();
  const username = generateUniqueUsername(firstName, lastName);
  const temporaryPassword = generateTemporaryPassword();
  const passwordHash = await hashPassword(temporaryPassword);

  db.prepare(
    `
      INSERT INTO users (
        id,
        full_name,
        first_name,
        last_name,
        username,
        password_hash,
        phone,
        email,
        is_active,
        role,
        created_at,
        updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
    `
  ).run(
    id,
    fullName,
    firstName,
    lastName,
    username,
    passwordHash,
    input.phone?.trim() || null,
    input.email?.trim() || null,
    input.role,
    now,
    now
  );

  return {
    user: getUserById(id)!,
    temporaryPassword,
  };
};

export const updateUserActiveState = (input: { userId: string; isActive: boolean }) => {
  const now = new Date().toISOString();

  db.prepare(
    `
      UPDATE users
      SET
        is_active = ?,
        updated_at = ?
      WHERE id = ?
    `
  ).run(input.isActive ? 1 : 0, now, input.userId);

  return getUserById(input.userId);
};

export const updateUserDetails = async (input: {
  userId: string;
  firstName: string;
  lastName: string;
  phone?: string | null;
  email?: string | null;
  role: Role;
  password?: string;
}) => {
  const now = new Date().toISOString();
  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  const fullName = `${firstName} ${lastName}`.trim();
  const nextPassword = input.password?.trim();
  const passwordHash = nextPassword ? await hashPassword(nextPassword) : null;

  db.prepare(
    `
      UPDATE users
      SET
        full_name = ?,
        first_name = ?,
        last_name = ?,
        phone = ?,
        email = ?,
        password_hash = COALESCE(?, password_hash),
        role = ?,
        updated_at = ?
      WHERE id = ?
    `
  ).run(
    fullName,
    firstName,
    lastName,
    input.phone?.trim() || null,
    input.email?.trim() || null,
    passwordHash,
    input.role,
    now,
    input.userId
  );

  return getUserById(input.userId);
};

export const getUserCreatedEventCount = (userId: string) => {
  const row = db
    .prepare(
      `
        SELECT COUNT(*) AS count
        FROM events
        WHERE created_by_id = ?
      `
    )
    .get(userId) as { count: number };

  return row.count;
};

export const deleteUser = (userId: string) => {
  db.prepare("DELETE FROM users WHERE id = ?").run(userId);
};

const listGuestsForEventIds = (eventIds: string[]) => {
  if (!eventIds.length) {
    return new Map<string, GuestDto[]>();
  }

  const placeholders = eventIds.map(() => "?").join(", ");
  const rows = db
    .prepare(
      `
        SELECT
          id, uid, first_name, last_name, full_name, department, role_title,
          mobile_number, status, checked_in_at, event_id, created_at, updated_at
        FROM guests
        WHERE event_id IN (${placeholders})
        ORDER BY CASE status WHEN 'ARRIVED' THEN 0 ELSE 1 END, full_name ASC
      `
    )
    .all(...eventIds) as GuestRow[];

  const grouped = new Map<string, GuestDto[]>();

  for (const row of rows) {
    const guests = grouped.get(row.event_id) ?? [];
    guests.push(mapGuest(row));
    grouped.set(row.event_id, guests);
  }

  return grouped;
};

export const listEvents = (): EventDto[] => {
  const eventRows = db
    .prepare(
      `
        SELECT
          e.id,
          e.name,
          e.starts_at,
          e.created_at,
          e.updated_at,
          e.created_by_id,
          u.full_name AS creator_full_name,
          u.first_name AS creator_first_name,
          u.last_name AS creator_last_name,
          u.username AS creator_username,
          u.phone AS creator_phone,
          u.email AS creator_email,
          u.is_active AS creator_is_active,
          u.role AS creator_role,
          u.created_at AS creator_created_at,
          u.updated_at AS creator_updated_at
        FROM events e
        INNER JOIN users u ON u.id = e.created_by_id
        ORDER BY e.starts_at ASC
      `
    )
    .all() as EventRow[];

  const guestMap = listGuestsForEventIds(eventRows.map((row) => row.id));

  return eventRows.map((row) => buildEvent(row, guestMap.get(row.id) ?? []));
};

export const createEvent = (input: {
  name: string;
  startsAt: string;
  createdById: string;
}): EventDto => {
  const id = randomUUID();
  const now = new Date().toISOString();

  db.prepare(
    `
      INSERT INTO events (id, name, starts_at, created_by_id, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `
  ).run(id, input.name.trim(), input.startsAt, input.createdById, now, now);

  return getEventById(id)!;
};

export const updateEvent = (input: { eventId: string; name: string; startsAt: string }) => {
  const now = new Date().toISOString();

  db.prepare(
    `
      UPDATE events
      SET
        name = ?,
        starts_at = ?,
        updated_at = ?
      WHERE id = ?
    `
  ).run(input.name.trim(), input.startsAt, now, input.eventId);

  return getEventById(input.eventId);
};

export const deleteEvent = (eventId: string) => {
  db.prepare("DELETE FROM events WHERE id = ?").run(eventId);
};

export const getEventById = (eventId: string): EventDto | null => {
  const eventRow = db
    .prepare(
      `
        SELECT
          e.id,
          e.name,
          e.starts_at,
          e.created_at,
          e.updated_at,
          e.created_by_id,
          u.full_name AS creator_full_name,
          u.first_name AS creator_first_name,
          u.last_name AS creator_last_name,
          u.username AS creator_username,
          u.phone AS creator_phone,
          u.email AS creator_email,
          u.is_active AS creator_is_active,
          u.role AS creator_role,
          u.created_at AS creator_created_at,
          u.updated_at AS creator_updated_at
        FROM events e
        INNER JOIN users u ON u.id = e.created_by_id
        WHERE e.id = ?
      `
    )
    .get(eventId) as EventRow | undefined;

  if (!eventRow) {
    return null;
  }

  const guests = db
    .prepare(
      `
        SELECT
          id, uid, first_name, last_name, full_name, department, role_title,
          mobile_number, status, checked_in_at, event_id, created_at, updated_at
        FROM guests
        WHERE event_id = ?
        ORDER BY CASE status WHEN 'ARRIVED' THEN 0 ELSE 1 END, full_name ASC
      `
    )
    .all(eventId) as GuestRow[];

  return buildEvent(eventRow, guests.map(mapGuest));
};

export const guestExistsForEvent = (eventId: string, fullName: string) => {
  const row = db
    .prepare(
      `
        SELECT id
        FROM guests
        WHERE event_id = ? AND full_name = ? COLLATE NOCASE
      `
    )
    .get(eventId, fullName.trim()) as { id: string } | undefined;

  return Boolean(row);
};

export const createGuest = (input: {
  eventId: string;
  firstName: string;
  lastName: string;
  department?: string;
  roleTitle?: string;
  mobileNumber?: string | null;
}): GuestDto => {
  const id = randomUUID();
  const uid = generateGuestUid();
  const now = new Date().toISOString();
  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  const fullName = `${firstName} ${lastName}`.trim();

  db.prepare(
    `
      INSERT INTO guests (
        id, uid, first_name, last_name, full_name, department, role_title, mobile_number,
        status, checked_in_at, event_id, created_at, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', NULL, ?, ?, ?)
    `
  ).run(
    id,
    uid,
    firstName,
    lastName,
    fullName,
    input.department?.trim() || "",
    input.roleTitle?.trim() || "",
    input.mobileNumber?.trim() || null,
    input.eventId,
    now,
    now
  );

  return getGuestForEvent(input.eventId, id)!;
};

export const importGuests = (
  eventId: string,
  guests: Array<{
    firstName: string;
    lastName: string;
    department?: string;
    roleTitle?: string;
    mobileNumber?: string | null;
  }>
) => {
  const now = new Date().toISOString();
  const existingRows = db
    .prepare(
      `
        SELECT full_name
        FROM guests
        WHERE event_id = ?
      `
    )
    .all(eventId) as Array<{ full_name: string }>;

  const existingNames = new Set(
    existingRows.map((row) => row.full_name.trim().toLocaleLowerCase())
  );

  const guestsToCreate = guests.filter((guest) => {
    const normalizedName = `${guest.firstName.trim()} ${guest.lastName.trim()}`
      .trim()
      .toLocaleLowerCase();

    if (!normalizedName || existingNames.has(normalizedName)) {
      return false;
    }

    existingNames.add(normalizedName);
    return true;
  });

  const insertGuest = db.prepare(
    `
      INSERT INTO guests (
        id, uid, first_name, last_name, full_name, department, role_title, mobile_number,
        status, checked_in_at, event_id, created_at, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', NULL, ?, ?, ?)
    `
  );

  const runImport = db.transaction(
    (
      rows: Array<{
        firstName: string;
        lastName: string;
        department?: string;
        roleTitle?: string;
        mobileNumber?: string | null;
      }>
    ) => {
    for (const guest of rows) {
      const firstName = guest.firstName.trim();
      const lastName = guest.lastName.trim();
      const fullName = `${firstName} ${lastName}`.trim();

      insertGuest.run(
        randomUUID(),
        generateGuestUid(),
        firstName,
        lastName,
        fullName,
        guest.department?.trim() || "",
        guest.roleTitle?.trim() || "",
        guest.mobileNumber?.trim() || null,
        eventId,
        now,
        now
      );
    }
    }
  );

  runImport(guestsToCreate);

  return guestsToCreate.length;
};

export const getGuestForEvent = (eventId: string, guestId: string): GuestDto | null => {
  const row = db
    .prepare(
      `
        SELECT
          id, uid, first_name, last_name, full_name, department, role_title,
          mobile_number, status, checked_in_at, event_id, created_at, updated_at
        FROM guests
        WHERE event_id = ? AND id = ?
      `
    )
    .get(eventId, guestId) as GuestRow | undefined;

  return row ? mapGuest(row) : null;
};

export const updateGuestArrival = (input: {
  eventId: string;
  guestId: string;
  arrived: boolean;
}) => {
  const now = new Date().toISOString();

  db.prepare(
    `
      UPDATE guests
      SET
        status = ?,
        checked_in_at = ?,
        updated_at = ?
      WHERE event_id = ? AND id = ?
    `
  ).run(
    input.arrived ? "ARRIVED" : "PENDING",
    input.arrived ? now : null,
    now,
    input.eventId,
    input.guestId
  );

  return getGuestForEvent(input.eventId, input.guestId);
};
