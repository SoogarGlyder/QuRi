import "server-only";

import { createLogger } from "@/core/observability/logger";
import {
  clearLoginAttempts,
  reserveLoginAttempt,
} from "@/features/auth/services/login-throttle.service";
import { verifyPassword } from "@/features/auth/services/password.service";
import { findPasswordHashById } from "@/features/users/repositories/user.repository";
import {
  updateAccount,
  type ManagementActor,
  type UpdateOutcome,
} from "@/features/users/services/user-management.service";

const logger = createLogger("profile.service");

export interface OwnProfileChanges {
  readonly name?: string | undefined;
  readonly phoneNumber?: string | undefined;
}

export interface PasswordChangeRequest {
  readonly currentPassword: string;
  readonly newPassword: string;
}

export type PasswordChangeOutcome =
  | { readonly status: "changed" }
  | { readonly status: "rate_limited" }
  | { readonly status: "wrong_current_password" }
  | { readonly status: "not_found" };

export function updateOwnProfile(
  actor: ManagementActor,
  changes: OwnProfileChanges,
): Promise<UpdateOutcome> {
  return updateAccount({
    actor,
    role: actor.role,
    targetId: actor.userId,
    changes,
    password: undefined,
  });
}

/**
 * Urutan sengaja: throttle → verifikasi password lama → simpan.
 * Menyimpan password mengisi `passwordChangedAt`, sehingga token lama (perangkat lain)
 * ditolak guard. Pemanggil wajib menerbitkan sesi baru untuk perangkat ini.
 */
export async function changeOwnPassword(
  actor: ManagementActor,
  { currentPassword, newPassword }: PasswordChangeRequest,
): Promise<PasswordChangeOutcome> {
  const ticket = await reserveLoginAttempt({
    identifier: actor.userId,
    clientIp: null,
    scope: "password-change",
  });
  if (ticket.isBlocked) return { status: "rate_limited" };

  const currentHash = await findPasswordHashById(actor.userId);

  // Hash tiruan dipakai saat akun hilang, sehingga waktu respons tetap sama.
  if (!(await verifyPassword(currentPassword, currentHash))) {
    logger.warn("Password change rejected: wrong current password.", {
      userId: actor.userId,
    });
    return { status: "wrong_current_password" };
  }

  const updateOutcome = await updateAccount({
    actor,
    role: actor.role,
    targetId: actor.userId,
    changes: {},
    password: newPassword,
  });
  if (updateOutcome.status !== "updated") return { status: "not_found" };

  await clearLoginAttempts(ticket);
  return { status: "changed" };
}