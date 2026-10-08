import "server-only";

import { getAuthEnvConfig } from "@/core/config/env";

let cachedSecret: Uint8Array | undefined;

/** Divalidasi di env.ts (wajib ada, minimal 32 karakter), lalu di-cache sekali per instance. */
export function getJwtSecret(): Uint8Array {
  cachedSecret ??= new TextEncoder().encode(getAuthEnvConfig().jwtSecret);
  return cachedSecret;
}