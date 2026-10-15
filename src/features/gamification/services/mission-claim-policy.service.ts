export type ClaimRejection = "not_found" | "not_completed" | "already_claimed";

export interface MissionClaimState {
  readonly isCompleted: boolean;
  readonly isClaimed: boolean;
}

/**
 * Dipakai setelah klaim kondisional GAGAL, untuk menjelaskan alasannya.
 * `null` berarti dokumen hari ini atau misi dengan kode itu tidak ada.
 */
export function resolveClaimRejection(state: MissionClaimState | null): ClaimRejection {
  if (state === null) return "not_found";
  if (state.isClaimed) return "already_claimed";
  if (!state.isCompleted) return "not_completed";

  // Selesai dan belum diklaim padahal klaim gagal: status berubah di antara dua pembacaan.
  return "already_claimed";
}