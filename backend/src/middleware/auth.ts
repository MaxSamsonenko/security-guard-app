import type { NextFunction, Request, Response } from "express";

import { getStoredUserById } from "../db/store.js";
import { verifyAuthToken } from "../lib/auth.js";

export interface RequestUser {
  id: string;
  username: string;
  role: "ADMIN" | "GUARD";
}

export interface AuthenticatedRequest extends Request {
  user: RequestUser;
}

export const requireAuth = (
  request: Request,
  response: Response,
  next: NextFunction
) => {
  const authorization = request.header("authorization");

  if (!authorization?.startsWith("Bearer ")) {
    response.status(401).json({ message: "Missing bearer token." });
    return;
  }

  const token = authorization.slice("Bearer ".length);

  try {
    const payload = verifyAuthToken(token);
    const user = getStoredUserById(payload.sub);

    if (!user || !user.isActive) {
      response.status(401).json({ message: "Invalid or expired token." });
      return;
    }

    (request as AuthenticatedRequest).user = {
      id: user.id,
      username: user.username,
      role: user.role,
    };
    next();
  } catch {
    response.status(401).json({ message: "Invalid or expired token." });
  }
};

export const requireRole =
  (...allowedRoles: Array<"ADMIN" | "GUARD">) =>
  (request: Request, response: Response, next: NextFunction) => {
    const { user } = request as AuthenticatedRequest;

    if (!allowedRoles.includes(user.role)) {
      response.status(403).json({ message: "You do not have access to this action." });
      return;
    }

    next();
  };
