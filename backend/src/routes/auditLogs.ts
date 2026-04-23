import { Router } from "express";
import { z } from "zod";

import { listAuditLogs } from "../db/store.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const querySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).optional(),
  entityType: z.string().trim().min(1).optional(),
  entityId: z.string().trim().min(1).optional(),
});

export const auditLogsRouter = Router();

auditLogsRouter.use(requireAuth, requireRole("ADMIN"));

auditLogsRouter.get("/", (request, response) => {
  const parsed = querySchema.safeParse(request.query);

  if (!parsed.success) {
    response.status(400).json({ message: "Invalid audit log query." });
    return;
  }

  const logs = listAuditLogs({
    limit: parsed.data.limit,
    entityType: parsed.data.entityType,
    entityId: parsed.data.entityId,
  });

  response.json({ logs });
});
