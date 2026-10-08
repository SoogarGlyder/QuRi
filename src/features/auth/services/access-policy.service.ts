import { EFFECTIVE_ROLE } from "@/features/auth/constants/access-policy.const";
import { AuthorizationError } from "@/features/auth/errors/auth.error";
import {
  resolveEffectiveRole,
  type RoleSubject,
} from "@/features/auth/services/effective-role.service";
import { QUANTUM_BRANCHES } from "@/features/users/constants/branch.const";
import { TEACHER_RANK, USER_ROLE, type UserRole } from "@/features/users/constants/users.const";

/**
 * Matriks kebijakan (satu-satunya sumber kebenaran):
 *
 * | Peran                    | Lihat area admin | Ubah data admin | Lintas cabang |
 * |--------------------------|------------------|-----------------|---------------|
 * | Admin                    | ya               | ya              | hanya cabang pusat |
 * | Pengajar Academic Staff  | ya               | ya              | tidak         |
 * | Pengajar Homeroom (Kakak Asuh) | ya         | tidak           | tidak         |
 * | Pengajar lain, Siswa     | tidak            | tidak           | tidak         |
 */

interface BranchSubject {
  readonly role: UserRole;
  readonly branchCode: string;
}

export type BranchFilter = { readonly branchCode: string } | Record<string, never>;

export function canViewAdminArea(subject: RoleSubject): boolean {
  return resolveEffectiveRole(subject) === EFFECTIVE_ROLE.ADMIN;
}

export function canEditAdminData({ role, rank }: RoleSubject): boolean {
  return (
    role === USER_ROLE.ADMIN.id ||
    (role === USER_ROLE.TEACHER.id && rank === TEACHER_RANK.ACADEMIC_STAFF)
  );
}

export function isSuperAdmin({ role, branchCode }: BranchSubject): boolean {
  return role === USER_ROLE.ADMIN.id && branchCode === QUANTUM_BRANCHES.CENTER.id;
}

export function buildBranchFilter(subject: BranchSubject): BranchFilter {
  if (isSuperAdmin(subject)) return {};

  if (!subject.branchCode) {
    throw new AuthorizationError("User does not have a valid branch code.");
  }

  return { branchCode: subject.branchCode };
}