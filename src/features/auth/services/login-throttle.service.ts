import "server-only";
import { createHash } from "node:crypto";

import { LOGIN_THROTTLE } from "@/features/auth/constants/login-throttle.const";
import {
  deleteAttempt,
  getAttemptCount,
  incrementAttemptCount,
} from "@/features/auth/repositories/login-attempt.repository";

const FINGERPRINT_LENGTH = 12;

export type ThrottleScope = "login" | "password-change";

interface ReserveLoginAttemptInput {
  readonly identifier: string;
  readonly clientIp: string | null;
  readonly scope?: ThrottleScope;
}

export interface LoginAttemptTicket {
  readonly isBlocked: boolean;
  readonly fingerprint: string;
  readonly identifierKey: string;
  readonly ipKey: string | null;
  readonly expiresAt: Date;
}

function hashValue(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function buildWindowKey(scope: "id" | "ip", value: string, windowIndex: number): string {
  return `${scope}:${windowIndex}:${hashValue(value)}`;
}

/**
 * Jendela tetap: kunci memuat nomor jendela sehingga jendela lama tidak pernah bertabrakan
 * dengan yang baru. Percobaan per-ID dihitung SEBELUM verifikasi (burst paralel tetap terbatas);
 * login sukses menghapusnya. Kegagalan per-IP dihitung setelah verifikasi.
 */
export async function reserveLoginAttempt(
  { identifier, clientIp, scope = "login" }: ReserveLoginAttemptInput,
  nowMs: number = Date.now(),
): Promise<LoginAttemptTicket> {
  const windowIndex = Math.floor(nowMs / LOGIN_THROTTLE.WINDOW_MS);
  const expiresAt = new Date((windowIndex + 1) * LOGIN_THROTTLE.WINDOW_MS);
  const normalizedIdentifier = identifier.trim().toLowerCase();

  const identifierKey = buildWindowKey("id", `${scope}|${normalizedIdentifier}`, windowIndex);
  const ipKey = clientIp === null ? null : buildWindowKey("ip", clientIp, windowIndex);

  const [attemptCount, ipFailureCount] = await Promise.all([
    incrementAttemptCount(identifierKey, expiresAt),
    ipKey === null ? Promise.resolve(0) : getAttemptCount(ipKey),
  ]);

  return {
    isBlocked:
      attemptCount > LOGIN_THROTTLE.MAX_ATTEMPTS_PER_IDENTIFIER ||
      ipFailureCount >= LOGIN_THROTTLE.MAX_FAILURES_PER_IP,
    fingerprint: hashValue(normalizedIdentifier).slice(0, FINGERPRINT_LENGTH),
    identifierKey,
    ipKey,
    expiresAt,
  };
}

export async function recordLoginFailure(ticket: LoginAttemptTicket): Promise<void> {
  if (ticket.ipKey === null) return;

  await incrementAttemptCount(ticket.ipKey, ticket.expiresAt);
}

export async function clearLoginAttempts(ticket: LoginAttemptTicket): Promise<void> {
  await deleteAttempt(ticket.identifierKey);
}