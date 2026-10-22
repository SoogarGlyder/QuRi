import { resolveStudyPointsBranchCodes } from "@/features/attendance/repositories/study-points.pipeline";
import { canEditAdminData, isSuperAdmin } from "@/features/auth/services/access-policy.service";
import { ACADEMIC_PERIOD } from "@/features/learning/constants/academic.const";
import type { TeacherRank, UserRole } from "@/features/users/constants/users.const";

/**
 * Presensi staf memengaruhi honor, jadi melihat, menyuntik, dan menghapus dibatasi ke Admin dan Academic Staff
 * (cabangnya sendiri; super admin semua cabang). Homeroom dan pengajar lain tidak.
 */
export interface StaffAdminActor {
  readonly userId: string;
  readonly role: UserRole;
  readonly rank: TeacherRank | undefined;
  readonly branchCode: string;
}

export type ManualDateCheck = "ok" | "future" | "out_of_period";

export function canManageStaffAttendance(actor: StaffAdminActor): boolean {
  return canEditAdminData(actor);
}

/** Daftar cabang untuk query (termasuk cabang bawaan lama, karena rekaman lama tersimpan sebagai pusat). */
export function resolveStaffBranchCodes(actor: StaffAdminActor): readonly string[] {
  return resolveStudyPointsBranchCodes(
    isSuperAdmin(actor) ? { kind: "all" } : { kind: "branch", branchCode: actor.branchCode },
  );
}

/** Tanggal tidak boleh di masa depan dan harus di dalam tahun ajaran (mencegah presensi fiktif di periode gaji lama). */
export function checkManualStaffDate(dateKey: string, todayKey: string): ManualDateCheck {
  if (dateKey > todayKey) return "future";

  return dateKey < ACADEMIC_PERIOD.START || dateKey > ACADEMIC_PERIOD.END ? "out_of_period" : "ok";
}