import {
  BRANCH_CONFIG,
  QUANTUM_BRANCHES,
  type BranchId,
} from "@/features/users/constants/branch.const";

export type BranchRejectionReason = "UNKNOWN_BRANCH_PREFIX" | "BRANCH_MISMATCH";

export type BranchResolution =
  | { readonly ok: true; readonly branchCode: string }
  | { readonly ok: false; readonly reason: BranchRejectionReason };

interface ResolveBranchInput {
  readonly participantId: string;
  readonly actorBranchCode: string;
  readonly isActorSuperAdmin: boolean;
}

export function findBranchIdByParticipantId(participantId: string): BranchId | null {
  const branchPrefix = participantId.slice(0, BRANCH_CONFIG.CODE_LENGTH);
  const matchedBranch = Object.values(QUANTUM_BRANCHES).find(
    (branch) => branch.id === branchPrefix,
  );

  return matchedBranch?.id ?? null;
}

/**
 * Super admin menentukan cabang dari awalan Nomor Peserta (awalan tak dikenal ditolak).
 * Pelaku lain hanya boleh mendaftarkan akun di cabangnya sendiri.
 */
export function resolveRegistrationBranch({
  participantId,
  actorBranchCode,
  isActorSuperAdmin,
}: ResolveBranchInput): BranchResolution {
  const prefixBranchId = findBranchIdByParticipantId(participantId);

  if (isActorSuperAdmin) {
    return prefixBranchId === null
      ? { ok: false, reason: "UNKNOWN_BRANCH_PREFIX" }
      : { ok: true, branchCode: prefixBranchId };
  }

  return prefixBranchId === actorBranchCode
    ? { ok: true, branchCode: actorBranchCode }
    : { ok: false, reason: "BRANCH_MISMATCH" };
}