import { BRANCH_ID } from "@/features/users/constants/branch.const";

/**
 * SEMENTARA: sesi lama tersimpan dengan cabang bawaan (pusat) karena kode lama tidak mengisi
 * branchCode. Hapus file ini dan semua pemakainya setelah backfill
 * (scripts/migrations/001-attendance-data-cleanup.ts, langkah "branch") dijalankan.
 */
export const LEGACY_SESSION_BRANCH_CODE = BRANCH_ID.CENTER;

export function buildSessionBranchCodes(branchCode: string): readonly string[] {
  return branchCode === LEGACY_SESSION_BRANCH_CODE
    ? [branchCode]
    : [branchCode, LEGACY_SESSION_BRANCH_CODE];
}