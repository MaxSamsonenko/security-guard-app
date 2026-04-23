import { API_BASE_URL } from "../config";
import type {
  CreateAccountResult,
  EventRecord,
  GuestImportInput,
  LoginResult,
  NewAccountInput,
  NewGuestInput,
  UpdateAccountInput,
  UserRecord,
} from "../types";

class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

const buildHeaders = (token?: string, hasJsonBody?: boolean) => {
  const headers: Record<string, string> = {};

  if (hasJsonBody) {
    headers["Content-Type"] = "application/json";
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  return headers;
};

const requestJson = async <T>(
  path: string,
  options: RequestInit = {},
  token?: string
): Promise<T> => {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      ...buildHeaders(token, Boolean(options.body)),
      ...(options.headers as Record<string, string> | undefined),
    },
  });

  const text = await response.text();
  let payload: Record<string, unknown> = {};

  if (text) {
    try {
      payload = JSON.parse(text) as Record<string, unknown>;
    } catch {
      if (!response.ok) {
        throw new ApiError(
          response.status,
          `The backend returned an unexpected response for ${options.method ?? "GET"} ${path}. Restart the backend and try again.`
        );
      }

      throw new ApiError(
        response.status,
        `The backend returned invalid data for ${options.method ?? "GET"} ${path}.`
      );
    }
  }

  if (!response.ok) {
    const message =
      typeof payload.message === "string" ? payload.message : "Request failed.";
    throw new ApiError(response.status, message);
  }

  return payload as T;
};

export const getApiErrorMessage = (error: unknown) => {
  if (error instanceof ApiError) {
    if (error.message === "Full name, username, password, and role are required.") {
      return "The backend is still using the older account API. Restart it, or try again with the compatibility fix now built into the app.";
    }

    return error.message;
  }

  if (error instanceof Error) {
    return error.message;
  }

  return "The app could not reach the backend.";
};

export const isUnauthorizedError = (error: unknown) =>
  error instanceof ApiError && error.status === 401;

const normalizeUser = (raw: Partial<UserRecord> & Record<string, unknown>): UserRecord => {
  const fallbackFullName =
    typeof raw.fullName === "string" && raw.fullName.trim()
      ? raw.fullName.trim()
      : [raw.firstName, raw.lastName]
          .filter((value): value is string => typeof value === "string" && value.trim().length > 0)
          .join(" ")
          .trim() || "Unnamed User";
  const fallbackNameParts = fallbackFullName.split(/\s+/);
  const firstName =
    typeof raw.firstName === "string" && raw.firstName.trim()
      ? raw.firstName.trim()
      : fallbackNameParts[0] ?? "";
  const lastName =
    typeof raw.lastName === "string" && raw.lastName.trim()
      ? raw.lastName.trim()
      : fallbackNameParts.slice(1).join(" ");

  return {
    id: String(raw.id ?? ""),
    firstName,
    lastName,
    fullName: fallbackFullName,
    username: typeof raw.username === "string" ? raw.username : "",
    phone: typeof raw.phone === "string" ? raw.phone : null,
    email: typeof raw.email === "string" ? raw.email : null,
    isActive: typeof raw.isActive === "boolean" ? raw.isActive : true,
    role: raw.role === "ADMIN" ? "ADMIN" : "GUARD",
    createdAt: typeof raw.createdAt === "string" ? raw.createdAt : undefined,
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : undefined,
  };
};

const normalizeEvent = (raw: EventRecord & Record<string, unknown>): EventRecord => ({
  id: String(raw.id ?? ""),
  name: typeof raw.name === "string" ? raw.name : "Unnamed Event",
  startsAt: typeof raw.startsAt === "string" ? raw.startsAt : new Date().toISOString(),
  createdAt: typeof raw.createdAt === "string" ? raw.createdAt : undefined,
  updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : undefined,
  createdById:
    typeof raw.createdById === "string"
      ? raw.createdById
      : typeof raw.createdBy === "object" && raw.createdBy && "id" in raw.createdBy
        ? String((raw.createdBy as { id?: unknown }).id ?? "")
        : "",
  createdBy:
    typeof raw.createdBy === "object" && raw.createdBy
      ? normalizeUser(raw.createdBy as Partial<UserRecord> & Record<string, unknown>)
      : undefined,
  guests: Array.isArray(raw.guests)
    ? raw.guests.map((guest) => ({
        id: String(guest.id ?? ""),
        uid: typeof guest.uid === "string" ? guest.uid : "",
        firstName: typeof guest.firstName === "string" ? guest.firstName : "",
        lastName: typeof guest.lastName === "string" ? guest.lastName : "",
        fullName: typeof guest.fullName === "string" ? guest.fullName : "Unnamed Guest",
        department: typeof guest.department === "string" ? guest.department : "",
        roleTitle: typeof guest.roleTitle === "string" ? guest.roleTitle : "",
        mobileNumber: typeof guest.mobileNumber === "string" ? guest.mobileNumber : null,
        status: guest.status === "ARRIVED" ? "ARRIVED" : "PENDING",
        checkedInAt: typeof guest.checkedInAt === "string" ? guest.checkedInAt : null,
        createdAt: typeof guest.createdAt === "string" ? guest.createdAt : undefined,
        updatedAt: typeof guest.updatedAt === "string" ? guest.updatedAt : undefined,
      }))
    : [],
});

const sanitizeUsernamePart = (value: string) =>
  value
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .trim();

const createLegacyUsername = (firstName: string, lastName: string) =>
  (
    `${sanitizeUsernamePart(firstName)}.${sanitizeUsernamePart(lastName)}`.replace(
      /^\.+|\.+$/g,
      ""
    ) || `user${Date.now().toString().slice(-6)}`
  );

const createLegacyPassword = () =>
  `Guard${Math.random().toString(36).slice(2, 6).toUpperCase()}${Math.floor(Math.random() * 90 + 10)}`;

export const authApi = {
  login: (username: string, password: string) =>
    requestJson<LoginResult & { user: UserRecord }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    }).then((result) => ({
      ...result,
      user: normalizeUser(result.user as Partial<UserRecord> & Record<string, unknown>),
    })),
  me: (token: string) =>
    requestJson<{ user: UserRecord }>("/auth/me", { method: "GET" }, token).then((result) => ({
      user: normalizeUser(result.user as Partial<UserRecord> & Record<string, unknown>),
    })),
};

export const usersApi = {
  list: (token: string) =>
    requestJson<{ users: UserRecord[] }>("/users", { method: "GET" }, token).then((result) => ({
      users: result.users.map((user) =>
        normalizeUser(user as Partial<UserRecord> & Record<string, unknown>)
      ),
    })),
  create: (token: string, input: NewAccountInput) => {
    const fullName = `${input.firstName.trim()} ${input.lastName.trim()}`.trim();
    const fallbackUsername = createLegacyUsername(input.firstName, input.lastName);
    const fallbackPassword = createLegacyPassword();

    return requestJson<CreateAccountResult>(
      "/users",
      {
        method: "POST",
        body: JSON.stringify({
          ...input,
          fullName,
          username: fallbackUsername,
          password: fallbackPassword,
        }),
      },
      token
    ).then((result) => ({
      user: normalizeUser(result.user as Partial<UserRecord> & Record<string, unknown>),
      temporaryPassword:
        typeof result.temporaryPassword === "string"
          ? result.temporaryPassword
          : fallbackPassword,
    }));
  },
  setActive: (token: string, userId: string, isActive: boolean) =>
    requestJson<{ user: UserRecord }>(
      `/users/${userId}/status`,
      {
        method: "PATCH",
        body: JSON.stringify({ isActive }),
      },
      token
    ).then((result) => ({
      user: normalizeUser(result.user as Partial<UserRecord> & Record<string, unknown>),
    })),
  update: (token: string, userId: string, input: UpdateAccountInput) =>
    requestJson<{ user: UserRecord }>(
      `/users/${userId}`,
      {
        method: "PATCH",
        body: JSON.stringify(input),
      },
      token
    ).then((result) => ({
      user: normalizeUser(result.user as Partial<UserRecord> & Record<string, unknown>),
    })),
  delete: (token: string, userId: string) =>
    requestJson<Record<string, never>>(
      `/users/${userId}`,
      {
        method: "DELETE",
      },
      token
    ),
};

export const eventsApi = {
  list: (token: string) =>
    requestJson<{ events: EventRecord[] }>("/events", { method: "GET" }, token).then((result) => ({
      events: result.events.map((event) => normalizeEvent(event as EventRecord & Record<string, unknown>)),
    })),
  create: (token: string, input: { name: string; startsAt: string }) =>
    requestJson<{ event: EventRecord }>(
      "/events",
      {
        method: "POST",
        body: JSON.stringify(input),
      },
      token
    ).then((result) => ({
      event: normalizeEvent(result.event as EventRecord & Record<string, unknown>),
    })),
  update: (token: string, eventId: string, input: { name: string; startsAt: string }) =>
    requestJson<{ event: EventRecord }>(
      `/events/${eventId}`,
      {
        method: "PATCH",
        body: JSON.stringify(input),
      },
      token
    ).then((result) => ({
      event: normalizeEvent(result.event as EventRecord & Record<string, unknown>),
    })),
  delete: (token: string, eventId: string) =>
    requestJson<Record<string, never>>(
      `/events/${eventId}`,
      {
        method: "DELETE",
      },
      token
    ),
  addGuest: (token: string, eventId: string, input: NewGuestInput) =>
    requestJson<{ guest: unknown }>(
      `/events/${eventId}/guests`,
      {
        method: "POST",
        body: JSON.stringify(input),
      },
      token
    ),
  importGuests: (token: string, eventId: string, guests: GuestImportInput[]) =>
    requestJson<{ importedCount: number }>(
      `/events/${eventId}/guests/import`,
      {
        method: "POST",
        body: JSON.stringify({ guests }),
      },
      token
    ),
  setArrival: (token: string, eventId: string, guestId: string, arrived: boolean) =>
    requestJson<{ guest: unknown }>(
      `/events/${eventId}/guests/${guestId}/arrival`,
      {
        method: "PATCH",
        body: JSON.stringify({ arrived }),
      },
      token
    ),
};
