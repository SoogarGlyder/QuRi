import "server-only";

import { createLogger } from "@/core/lib/logger";
import { HOME_PATH_BY_ROLE } from "@/features/auth/constants/access-policy.const";
import { resolveEffectiveRole } from "@/features/auth/services/effective-role.service";
import {
  clearLoginAttempts,
  recordLoginFailure,
  reserveLoginAttempt,
} from "@/features/auth/services/login-throttle.service";
import { verifyPassword } from "@/features/auth/services/password.service";
import type { SessionUser } from "@/features/auth/services/session.service";
import { USER_ROLE, USER_STATUS } from "@/features/users/constants/users.const";
import { findLoginCandidates } from "@/features/users/repositories/user.repository";
import type { LoginCandidate } from "@/features/users/schemas/user-record.schema";

const logger = createLogger("login.service");

interface LoginRequest {
  readonly identifier: string;
  readonly password: string;
  readonly clientIp: string | null;
}

export type LoginOutcome =
  | { readonly status: "success"; readonly sessionUser: SessionUser; readonly redirectTo: string }
  | { readonly status: "rate_limited" }
  | { readonly status: "invalid_credentials" }
  | { readonly status: "ambiguous" }
  | { readonly status: "inactive" };

async function filterCandidatesByPassword(
  candidates: readonly LoginCandidate[],
  password: string,
): Promise<readonly LoginCandidate[]> {
  if (candidates.length === 0) {
    // Perbandingan bcrypt tiruan: waktu respons akun tak ada sama dengan akun yang ada.
    await verifyPassword(password, null);
    return [];
  }

  const checks = await Promise.all(
    candidates.map(async (candidate) => ({
      candidate,
      isMatch: await verifyPassword(password, candidate.passwordHash),
    })),
  );

  return checks.filter(({ isMatch }) => isMatch).map(({ candidate }) => candidate);
}

function toSessionUser(candidate: LoginCandidate): SessionUser {
  return {
    id: candidate.id,
    role: candidate.role,
    rank: candidate.role === USER_ROLE.TEACHER.id ? candidate.rank : undefined,
    branchCode: candidate.branchCode,
  };
}

/**
 * Urutan sengaja: throttle → kandidat → password → baru status akun,
 * agar status "nonaktif" tidak bocor ke orang yang tidak tahu password.
 */
export async function authenticateUser(request: LoginRequest): Promise<LoginOutcome> {
  const ticket = await reserveLoginAttempt({
    identifier: request.identifier,
    clientIp: request.clientIp,
  });

  if (ticket.isBlocked) {
    logger.warn("Login blocked by throttle.", { fingerprint: ticket.fingerprint });
    return { status: "rate_limited" };
  }

  const candidates = await findLoginCandidates(request.identifier);
  const matches = await filterCandidatesByPassword(candidates, request.password);
  const matchedCandidate = matches[0];

  if (matchedCandidate === undefined) {
    await recordLoginFailure(ticket);
    logger.warn("Login failed.", {
      fingerprint: ticket.fingerprint,
      candidateCount: candidates.length,
    });
    return { status: "invalid_credentials" };
  }

  if (matches.length > 1) {
    logger.warn("Login identifier matched several accounts with the same password.", {
      fingerprint: ticket.fingerprint,
      matchCount: matches.length,
    });
    return { status: "ambiguous" };
  }

  if (matchedCandidate.status === USER_STATUS.INACTIVE) {
    logger.warn("Inactive account tried to log in.", { userId: matchedCandidate.id });
    return { status: "inactive" };
  }

  await clearLoginAttempts(ticket);

  const sessionUser = toSessionUser(matchedCandidate);
  logger.info("User logged in.", { userId: sessionUser.id, role: sessionUser.role });

  return {
    status: "success",
    sessionUser,
    redirectTo: HOME_PATH_BY_ROLE[resolveEffectiveRole(sessionUser)],
  };
}