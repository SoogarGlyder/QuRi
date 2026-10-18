import { canViewAdminArea, isSuperAdmin } from "@/features/auth/services/access-policy.service";
import { canViewClass } from "@/features/schedule";
import { USER_ROLE, type TeacherRank, type UserRole } from "@/features/users/constants/users.const";

/**
 * | Peran                           | Rapor siswa                        | Rekap penggajian guru |
 * |---------------------------------|------------------------------------|-----------------------|
 * | Super admin                     | semua cabang                       | semua cabang          |
 * | Admin                           | cabangnya                          | cabangnya             |
 * | Academic Staff                  | cabangnya                          | tidak                 |
 * | Homeroom (Kakak Asuh)           | kelas binaannya (bila ada), cabangnya | tidak              |
 * | Pengajar lain, siswa            | tidak                              | tidak                 |
 */
export interface ReportActor {
  readonly userId: string;
  readonly role: UserRole;
  readonly rank: TeacherRank | undefined;
  readonly branchCode: string;
  readonly assignedClasses: readonly string[];
}

function isBranchAllowed(actor: ReportActor, branchCode: string): boolean {
  return isSuperAdmin(actor) || actor.branchCode === branchCode;
}

export function canViewStudentReport(
  actor: ReportActor,
  student: { readonly branchCode: string; readonly studentClass: string | null },
): boolean {
  return (
    canViewAdminArea(actor) &&
    isBranchAllowed(actor, student.branchCode) &&
    canViewClass(actor, student.studentClass ?? "")
  );
}

/** Data penggajian adalah data SDM sensitif: hanya peran Admin (bukan Academic Staff atau Homeroom). */
export function canViewTeacherPayroll(
  actor: ReportActor,
  teacher: { readonly branchCode: string },
): boolean {
  return actor.role === USER_ROLE.ADMIN.id && isBranchAllowed(actor, teacher.branchCode);
}