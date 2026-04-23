import "dotenv/config";

import { z } from "zod";

const rawEnvSchema = z.object({
  DATABASE_URL: z.string().min(1).optional(),
  DATA_DIR: z.string().min(1).optional(),
  JWT_SECRET: z.string().min(16),
  PORT: z.coerce.number().int().positive().default(4000),
  RAILWAY_VOLUME_MOUNT_PATH: z.string().min(1).optional(),
});

const rawEnv = rawEnvSchema.parse(process.env);

const dataDir =
  rawEnv.DATA_DIR?.trim() ||
  rawEnv.RAILWAY_VOLUME_MOUNT_PATH?.trim() ||
  "";

const databaseUrl =
  rawEnv.DATABASE_URL?.trim() ||
  (dataDir ? `file:${dataDir.replace(/\\/g, "/")}/security-guard.db` : "file:./dev.db");

export const env = {
  DATABASE_URL: databaseUrl,
  DATA_DIR: dataDir || null,
  JWT_SECRET: rawEnv.JWT_SECRET,
  PORT: rawEnv.PORT,
  RAILWAY_VOLUME_MOUNT_PATH: rawEnv.RAILWAY_VOLUME_MOUNT_PATH?.trim() || null,
};