import "server-only";
import { cache } from "react";

import { createLogger } from "@/core/observability/logger";
import { findAuthSnapshotById } from "@/features/users/repositories/user.repository";
import {
  canEditAdminData,
  canViewAdminArea,
  isSuperAdmin,
} from "@/features/auth/services/access-policy.service";
import { getSession } from "@/features/auth/services/session.service";
import {
  USER_ROLE,
  USER_STATUS,
  type TeacherRank,
  type UserRole,
} from "@/features/users/constants/users.const";

const logger = createLogger("guard.service");

const DEFAULT_TEACHER_ROLES: readonly UserRole[] = [
  USER_ROLE.TEACHER.id,
  USER_ROLE.ADMIN.id,
];

/**
 * Konteks otorisasi dari DB (bukan dari token). `role` adalah role di DB:
 * Homeroom/Academic Staff tetap "pengajar". Gunakan canViewAdminArea(context)
 * untuk mengecek akses admin, jangan membandingkan role dengan "admin".
 */
export interface AuthContext {
  readonly userId: string;
  readonly role: UserRole;
  readonly rank: TeacherRank | undefined;
  readonly branchCode: string;
  readonly assignedClasses: readonly string[];
}

const getAuthContext = cache(async (): Promise<AuthContext | null> => {
  const session = await getSession();
  if (!session) return null;

  const snapshot = await findAuthSnapshotById(session.userId);

  const isSessionRevoked =
    snapshot !== null &&
    snapshot.passwordChangedAt !== undefined &&
    session.iat < Math.floor(snapshot.passwordChangedAt.getTime() / 1000);

  if (!snapshot || snapshot.status !== USER_STATUS.ACTIVE || isSessionRevoked) {
    logger.warn("Rejected a valid session of a missing, inactive, or revoked user.", {
      userId: session.userId,
      isSessionRevoked,
    });
    return null;
  }

  return {
    userId: session.userId,
    role: snapshot.role,
    rank: snapshot.rank,
    branchCode: snapshot.branchCode,
    assignedClasses: snapshot.assignedClasses,
  };
});

async function authorizeWhen(
  guardName: string,
  isAllowed: (context: AuthContext) => boolean,
): Promise<AuthContext | null> {
  const context = await getAuthContext();
  if (!context) return null;

  if (isAllowed(context)) return context;

  logger.warn("Access denied by guard.", {
    guard: guardName,
    userId: context.userId,
    role: context.role,
  });
  return null;
}

export function authorizeUser(): Promise<AuthContext | null> {
  return authorizeWhen("authorizeUser", () => true);
}

export function authorizeStudent(): Promise<AuthContext | null> {
  return authorizeWhen(
    "authorizeStudent",
    (context) => context.role === USER_ROLE.STUDENT.id,
  );
}

/** Jika `allowedRoles` memuat admin, Homeroom dan Academic Staff ikut diizinkan. */
export function authorizeTeacher(
  allowedRoles: readonly UserRole[] = DEFAULT_TEACHER_ROLES,
): Promise<AuthContext | null> {
  return authorizeWhen(
    "authorizeTeacher",
    (context) =>
      allowedRoles.includes(context.role) ||
      (allowedRoles.includes(USER_ROLE.ADMIN.id) && canViewAdminArea(context)),
  );
}

export function authorizeAdminViewer(): Promise<AuthContext | null> {
  return authorizeWhen("authorizeAdminViewer", canViewAdminArea);
}

export function authorizeAdminEditor(): Promise<AuthContext | null> {
  return authorizeWhen("authorizeAdminEditor", canEditAdminData);
}

export function authorizeSuperAdmin(): Promise<AuthContext | null> {
  return authorizeWhen("authorizeSuperAdmin", isSuperAdmin);
}