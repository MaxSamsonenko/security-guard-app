import { Router } from "express";
import Database from "better-sqlite3";
import { z } from "zod";

import {
  createAuditLog,
  createUser,
  deleteUser,
  getStoredUserById,
  getUserCreatedEventCount,
  listUsers,
  updateUserDetails,
  updateUserActiveState,
} from "../db/store.js";
import { AuthenticatedRequest, requireAuth, requireRole } from "../middleware/auth.js";
import { broadcastCollectionsInvalidated } from "../realtime/socketHub.js";

const createUserSchema = z.object({
  firstName: z.string().trim().min(1),
  lastName: z.string().trim().min(1),
  phone: z.string().trim().optional(),
  email: z.string().trim().email().optional().or(z.literal("")),
  role: z.enum(["ADMIN", "GUARD"]),
});

const updateStatusSchema = z.object({
  isActive: z.boolean(),
});

const updateUserSchema = z.object({
  firstName: z.string().trim().min(1),
  lastName: z.string().trim().min(1),
  phone: z.string().trim().optional(),
  email: z.string().trim().email().optional().or(z.literal("")),
  password: z.string().trim().min(6).optional().or(z.literal("")),
  role: z.enum(["ADMIN", "GUARD"]),
});

export const usersRouter = Router();

usersRouter.use(requireAuth, requireRole("ADMIN"));

const isUniqueConstraintError = (error: unknown) =>
  error instanceof Database.SqliteError && error.code === "SQLITE_CONSTRAINT_UNIQUE";

const getUserPayloadErrorMessage = (issues: Array<{ path: PropertyKey[] }>) => {
  const issueFields = new Set(
    issues
      .map((issue) => String(issue.path[0] ?? ""))
      .filter(Boolean)
  );

  if (issueFields.has("firstName") || issueFields.has("lastName") || issueFields.has("role")) {
    return "First name, last name, and role are required.";
  }

  if (issueFields.has("email")) {
    return "Email must be valid or left empty.";
  }

  if (issueFields.has("password")) {
    return "New password must be at least 6 characters or left empty.";
  }

  return "Please check the account details and try again.";
};

usersRouter.get("/", async (_request, response) => {
  response.json({ users: listUsers() });
});

usersRouter.post("/", async (request, response) => {
  const authRequest = request as AuthenticatedRequest;
  const parsed = createUserSchema.safeParse(request.body);

  if (!parsed.success) {
    response.status(400).json({
      message: getUserPayloadErrorMessage(parsed.error.issues),
    });
    return;
  }

  try {
    const { user, temporaryPassword } = await createUser({
      firstName: parsed.data.firstName.trim(),
      lastName: parsed.data.lastName.trim(),
      phone: parsed.data.phone?.trim() || null,
      email: parsed.data.email?.trim() || null,
      role: parsed.data.role,
    });

    createAuditLog({
      actorUserId: authRequest.user.id,
      action: "USER_CREATED",
      entityType: "USER",
      entityId: user.id,
      summary: `${authRequest.user.username} created ${user.role.toLowerCase()} account ${user.username}.`,
      metadata: {
        createdUserId: user.id,
        createdUsername: user.username,
        createdRole: user.role,
        hasPhone: Boolean(user.phone),
        hasEmail: Boolean(user.email),
      },
    });

    broadcastCollectionsInvalidated({
      collections: ["users"],
      reason: "user.created",
      entityId: user.id,
      userId: user.id,
    });

    response.status(201).json({ user, temporaryPassword });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      response.status(409).json({ message: "That username already exists." });
      return;
    }

    throw error;
  }
});

usersRouter.patch("/:userId/status", async (request, response) => {
  const authRequest = request as unknown as AuthenticatedRequest;
  const parsed = updateStatusSchema.safeParse(request.body);

  if (!parsed.success) {
    response.status(400).json({ message: "Account status is required." });
    return;
  }

  const targetUser = getStoredUserById(request.params.userId);

  if (!targetUser) {
    response.status(404).json({ message: "User not found." });
    return;
  }

  if (targetUser.id === authRequest.user.id && !parsed.data.isActive) {
    response.status(400).json({ message: "You cannot disable your own account." });
    return;
  }

  const user = updateUserActiveState({
    userId: targetUser.id,
    isActive: parsed.data.isActive,
  });

  createAuditLog({
    actorUserId: authRequest.user.id,
    action: parsed.data.isActive ? "USER_ENABLED" : "USER_DISABLED",
    entityType: "USER",
    entityId: targetUser.id,
    summary: `${authRequest.user.username} ${parsed.data.isActive ? "enabled" : "disabled"} account ${targetUser.username}.`,
    metadata: {
      targetUserId: targetUser.id,
      targetUsername: targetUser.username,
      isActive: parsed.data.isActive,
    },
  });

  broadcastCollectionsInvalidated({
    collections: ["users"],
    reason: "user.updated",
    entityId: targetUser.id,
    userId: targetUser.id,
  });

  response.json({ user });
});

usersRouter.patch("/:userId", async (request, response) => {
  const authRequest = request as unknown as AuthenticatedRequest;
  const parsed = updateUserSchema.safeParse(request.body);

  if (!parsed.success) {
    response.status(400).json({
      message: getUserPayloadErrorMessage(parsed.error.issues),
    });
    return;
  }

  const targetUser = getStoredUserById(request.params.userId);

  if (!targetUser) {
    response.status(404).json({ message: "User not found." });
    return;
  }

  if (targetUser.id === authRequest.user.id && parsed.data.role !== authRequest.user.role) {
    response.status(400).json({
      message: "You cannot change your own role.",
    });
    return;
  }

  const previousUser = {
    firstName: targetUser.firstName,
    lastName: targetUser.lastName,
    phone: targetUser.phone,
    email: targetUser.email,
    role: targetUser.role,
  };

  const user = await updateUserDetails({
    userId: targetUser.id,
    firstName: parsed.data.firstName.trim(),
    lastName: parsed.data.lastName.trim(),
    phone: parsed.data.phone?.trim() || null,
    email: parsed.data.email?.trim() || null,
    password: parsed.data.password?.trim() || undefined,
    role: parsed.data.role,
  });

  if (!user) {
    response.status(404).json({ message: "User not found." });
    return;
  }

  createAuditLog({
    actorUserId: authRequest.user.id,
    action: "USER_UPDATED",
    entityType: "USER",
    entityId: targetUser.id,
    summary: `${authRequest.user.username} updated account ${targetUser.username}.`,
    metadata: {
      targetUserId: targetUser.id,
      targetUsername: targetUser.username,
      previousUser,
      nextUser: {
        firstName: user.firstName,
        lastName: user.lastName,
        phone: user.phone,
        email: user.email,
        role: user.role,
        passwordChanged: Boolean(parsed.data.password?.trim()),
      },
    },
  });

  broadcastCollectionsInvalidated({
    collections: ["users"],
    reason: "user.updated",
    entityId: targetUser.id,
    userId: targetUser.id,
  });

  response.json({ user });
});

usersRouter.delete("/:userId", async (request, response) => {
  const authRequest = request as unknown as AuthenticatedRequest;
  const targetUser = getStoredUserById(request.params.userId);

  if (!targetUser) {
    response.status(404).json({ message: "User not found." });
    return;
  }

  if (targetUser.id === authRequest.user.id) {
    response.status(400).json({ message: "You cannot delete your own account." });
    return;
  }

  if (getUserCreatedEventCount(targetUser.id) > 0) {
    response.status(409).json({
      message: "This account created events and cannot be deleted. Disable it instead.",
    });
    return;
  }

  deleteUser(targetUser.id);

  createAuditLog({
    actorUserId: authRequest.user.id,
    action: "USER_DELETED",
    entityType: "USER",
    entityId: targetUser.id,
    summary: `${authRequest.user.username} deleted account ${targetUser.username}.`,
    metadata: {
      targetUserId: targetUser.id,
      targetUsername: targetUser.username,
    },
  });

  broadcastCollectionsInvalidated({
    collections: ["users"],
    reason: "user.deleted",
    entityId: targetUser.id,
    userId: targetUser.id,
  });

  response.status(204).send();
});
