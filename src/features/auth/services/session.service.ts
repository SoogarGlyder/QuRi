import "server-only";
import { SignJWT } from "jose";
import { cookies } from "next/headers";
import { cache } from "react";

import { AUTH_CONFIG } from "@/core/config/auth.const";
import { getAuthEnvConfig } from "@/core/config/env";
import { createLogger, serializeError } from "@/core/observability/logger";
import { SessionCreationError } from "@/features/auth/errors/auth.error";
import type { SessionPayload } from "@/features/auth/schemas/session.schema";
import { getJwtSecret } from "@/features/auth/services/jwt-secret.service";
import { verifySessionToken } from "@/features/auth/services/session-verifier.service";
import type { TeacherRank, UserRole } from "@/features/users/constants/users.const";
import { USER_ROLE } from "@/features/users/constants/users.const";

interface SessionUserSource {
  readonly id: string;
  readonly role: UserRole;
  readonly rank?: TeacherRank | undefined;
  readonly branchCode: string;
}

const logger = createLogger("session.service");

/** DTO eksplisit: service ini tidak perlu tahu bentuk dokumen Mongoose. */
export interface SessionUser {
  readonly id: string;
  readonly role: UserRole;
  readonly rank?: TeacherRank | undefined;
  readonly branchCode: string;
}

function buildSessionCookieOptions() {
  return {
    httpOnly: true,
    secure: getAuthEnvConfig().isProduction,
    sameSite: "lax",
    path: "/",
    maxAge: AUTH_CONFIG.SESSION_MAX_AGE_SECONDS,
  } as const;
}

export function signSessionToken(user: SessionUser): Promise<string> {
  return new SignJWT({
    userId: user.id,
    role: user.role,
    rank: user.rank,
    branchCode: user.branchCode,
  })
    .setProtectedHeader({ alg: AUTH_CONFIG.JWT_ALGORITHM })
    .setIssuedAt()
    .setExpirationTime(`${AUTH_CONFIG.SESSION_MAX_AGE_SECONDS}s`)
    .sign(getJwtSecret());
}

export async function createSession(user: SessionUser): Promise<void> {
  try {
    const token = await signSessionToken(user);
    const cookieStore = await cookies();

    cookieStore.set(AUTH_CONFIG.COOKIE_NAME, token, buildSessionCookieOptions());
  } catch (error) {
    logger.error("Failed to create session.", {
      userId: user.id,
      error: serializeError(error),
    });
    throw new SessionCreationError("Failed to create session.", { cause: error });
  }
}

/**
 * Hanya membaca klaim token. Untuk otorisasi Server Action gunakan guard.service.
 * Error konfigurasi (JWT_SECRET) sengaja tidak ditangkap agar gagal keras.
 */
export const getSession = cache(async (): Promise<SessionPayload | null> => {
  const cookieStore = await cookies();
  const verification = await verifySessionToken(
    cookieStore.get(AUTH_CONFIG.COOKIE_NAME)?.value,
  );

  if (verification.status === "invalid") {
    logger.warn("Rejected an invalid session token.");
  }

  return verification.status === "valid" ? verification.session : null;
});

export async function destroySession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(AUTH_CONFIG.COOKIE_NAME);
}

export function toSessionUser(account: SessionUserSource): SessionUser {
  return {
    id: account.id,
    role: account.role,
    rank: account.role === USER_ROLE.TEACHER.id ? account.rank : undefined,
    branchCode: account.branchCode,
  };
}