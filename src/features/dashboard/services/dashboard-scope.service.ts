import type { StudyPointsBranchScope } from "@/features/attendance";
import { buildBranchFilter, isSuperAdmin, type BranchFilter } from "@/features/auth/services/access-policy.service";
import { resolveClassScope } from "@/features/schedule";
import type { TeacherRank, UserRole } from "@/features/users/constants/users.const";

export interface DashboardViewer {
  readonly userId: string;
  readonly role: UserRole;
  readonly rank: TeacherRank | undefined;
  readonly branchCode: string;
  readonly assignedClasses: readonly string[];
}

export interface DashboardScope {
  readonly branchFilter: BranchFilter;
  readonly branchScope: StudyPointsBranchScope;
  /** `null` = semua kelas. Homeroom dengan kelas binaan hanya melihat kelas binaannya. */
  readonly classes: readonly string[] | null;
}

/** Peran SEBENARNYA dari database yang dipakai (peran tidak lagi dipalsukan sebagai ADMIN). */
export function resolveDashboardScope(viewer: DashboardViewer): DashboardScope {
  return {
    branchFilter: buildBranchFilter(viewer),
    branchScope: isSuperAdmin(viewer)
      ? { kind: "all" }
      : { kind: "branch", branchCode: viewer.branchCode },
    classes: resolveClassScope(viewer),
  };
}