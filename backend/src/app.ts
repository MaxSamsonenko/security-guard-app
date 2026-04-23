import cors from "cors";
import express from "express";
import type { NextFunction, Request, Response } from "express";

import { auditLogsRouter } from "./routes/auditLogs.js";
import { authRouter } from "./routes/auth.js";
import { eventsRouter } from "./routes/events.js";
import { usersRouter } from "./routes/users.js";

export const app = express();

app.use(cors());
app.use(express.json());

app.get("/health", (_request, response) => {
  response.json({
    status: "ok",
    service: "security-guard-backend",
    now: new Date().toISOString(),
  });
});

app.use("/auth", authRouter);
app.use("/audit-logs", auditLogsRouter);
app.use("/users", usersRouter);
app.use("/events", eventsRouter);

app.use(
  (error: unknown, _request: Request, response: Response, _next: NextFunction) => {
    console.error(error);
    response.status(500).json({ message: "Internal server error." });
  }
);
