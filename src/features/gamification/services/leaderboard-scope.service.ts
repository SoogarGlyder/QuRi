import { isSuperAdmin, type BranchFilter } from "@/features/auth/services/access-policy.service";
import type { UserRole } from "@/features/users/constants/users.const";

/**
 * Super admin melihat semua cabang. Peran lain, TERMASUK pengguna berkode cabang pusat
 * (siswa data lama, guru, Academic Staff), hanya melihat cabangnya sendiri.
 */
export type LeaderboardScope =
  | { readonly kind: "all" }
  | { readonly kind: "branch"; readonly branchCode: string };

export interface LeaderboardViewer {
  readonly role: UserRole;
  readonly branchCode: string;
}

export function resolveLeaderboardScope(viewer: LeaderboardViewer): LeaderboardScope {
  return isSuperAdmin(viewer) ? { kind: "all" } : { kind: "branch", branchCode: viewer.branchCode };
}

export function toBranchFilter(scope: LeaderboardScope): BranchFilter {
  return scope.kind === "all" ? {} : { branchCode: scope.branchCode };
}