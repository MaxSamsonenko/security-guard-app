import { Router } from "express";
import { z } from "zod";

import { createAuditLog, getUserById, getUserByUsername } from "../db/store.js";
import { signAuthToken, verifyPassword } from "../lib/auth.js";
import { AuthenticatedRequest, requireAuth } from "../middleware/auth.js";

const loginSchema = z.object({
  username: z.string().trim().min(1),
  password: z.string().min(1),
});

export const authRouter = Router();

authRouter.post("/login", async (request, response) => {
  const parsed = loginSchema.safeParse(request.body);

  if (!parsed.success) {
    response.status(400).json({ message: "Username and password are required." });
    return;
  }

  const user = getUserByUsername(parsed.data.username.trim());

  if (!user) {
    createAuditLog({
      action: "AUTH_LOGIN_FAILED",
      entityType: "AUTH",
      summary: `Failed login attempt for username ${parsed.data.username.trim().toLocaleLowerCase()}.`,
      metadata: {
        username: parsed.data.username.trim().toLocaleLowerCase(),
        reason: "user_not_found",
      },
    });
    response.status(401).json({ message: "Invalid username or password." });
    return;
  }

  const passwordOk = await verifyPassword(parsed.data.password, user.passwordHash);

  if (!user.isActive) {
    createAuditLog({
      actorUserId: user.id,
      action: "AUTH_LOGIN_BLOCKED_DISABLED",
      entityType: "AUTH",
      entityId: user.id,
      summary: `Blocked login attempt for disabled account ${user.username}.`,
      metadata: {
        username: user.username,
        reason: "account_disabled",
      },
    });
    response.status(403).json({ message: "This account is disabled." });
    return;
  }

  if (!passwordOk) {
    createAuditLog({
      actorUserId: user.id,
      action: "AUTH_LOGIN_FAILED",
      entityType: "AUTH",
      entityId: user.id,
      summary: `Failed login attempt for ${user.username}.`,
      metadata: {
        username: user.username,
        reason: "invalid_password",
      },
    });
    response.status(401).json({ message: "Invalid username or password." });
    return;
  }

  const token = signAuthToken({
    sub: user.id,
    username: user.username,
    role: user.role,
  });

  createAuditLog({
    actorUserId: user.id,
    action: "AUTH_LOGIN_SUCCEEDED",
    entityType: "AUTH",
    entityId: user.id,
    summary: `${user.fullName} signed in.`,
    metadata: {
      username: user.username,
      role: user.role,
    },
  });

  const { passwordHash: _passwordHash, ...publicUser } = user;

  response.json({
    token,
    user: publicUser,
  });
});

authRouter.get("/me", requireAuth, async (request, response) => {
  const authRequest = request as AuthenticatedRequest;

  const user = getUserById(authRequest.user.id);

  if (!user) {
    response.status(404).json({ message: "User not found." });
    return;
  }

  response.json({ user });
});
