import "server-only";
import { z } from "zod";

import { EnvironmentValidationError } from "@/core/errors/environment-validation-error";

const MONGODB_URI_PATTERN = /^mongodb(\+srv)?:\/\/.+/;
const DEFAULT_MONGODB_MAX_POOL_SIZE = 5;
const DEFAULT_MONGODB_SERVER_SELECTION_TIMEOUT_MS = 5_000;
const DEFAULT_MONGODB_SOCKET_TIMEOUT_MS = 45_000;

const databaseEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  MONGODB_URI: z
    .string()
    .regex(MONGODB_URI_PATTERN, "must start with mongodb:// or mongodb+srv://"),
  MONGODB_MAX_POOL_SIZE: z.coerce
    .number()
    .int()
    .positive()
    .default(DEFAULT_MONGODB_MAX_POOL_SIZE),
  MONGODB_SERVER_SELECTION_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(DEFAULT_MONGODB_SERVER_SELECTION_TIMEOUT_MS),
  MONGODB_SOCKET_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(DEFAULT_MONGODB_SOCKET_TIMEOUT_MS),
  MONGODB_IP_FAMILY: z
    .enum(["4", "6"])
    .transform((value): 4 | 6 => (value === "4" ? 4 : 6))
    .optional(),
});

export interface DatabaseConfig {
  readonly uri: string;
  readonly isProduction: boolean;
  readonly maxPoolSize: number;
  readonly serverSelectionTimeoutMs: number;
  readonly socketTimeoutMs: number;
  readonly ipFamily: 4 | 6 | undefined;
}

/**
 * Dibaca secara lazy (saat koneksi pertama dibuat), bukan saat modul di-import,
 * agar `next build` tidak gagal ketika env runtime belum tersedia.
 * Pesan error hanya memuat NAMA variabel, tidak pernah nilainya.
 */
export function getDatabaseConfig(): DatabaseConfig {
  const result = databaseEnvSchema.safeParse(process.env);

  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");

    throw new EnvironmentValidationError(
      `Invalid database environment variables. ${details}`,
    );
  }

  const env = result.data;

  return {
    uri: env.MONGODB_URI,
    isProduction: env.NODE_ENV === "production",
    maxPoolSize: env.MONGODB_MAX_POOL_SIZE,
    serverSelectionTimeoutMs: env.MONGODB_SERVER_SELECTION_TIMEOUT_MS,
    socketTimeoutMs: env.MONGODB_SOCKET_TIMEOUT_MS,
    ipFamily: env.MONGODB_IP_FAMILY,
  };
}