import type { ClaimRejection } from "@/features/gamification/services/mission-claim-policy.service";

export const MISSION_MESSAGE = {
  LOADED: "Misi hari ini dimuat.",
  LOAD_FAILED: "Gagal memuat misi harian.",
  CLAIM_FAILED: "Gagal klaim hadiah.",
  INVALID_MISSION: "Misi tidak valid.",
  CLAIMED: (expBonus: number): string => `Berhasil klaim +${expBonus} EXP!`,
} as const;

export const MISSION_CLAIM_REJECTION_MESSAGE = {
  not_found: "Misi tidak ditemukan.",
  not_completed: "Selesaikan misi terlebih dahulu!",
  already_claimed: "Hadiah misi ini sudah diklaim.",
} satisfies Record<ClaimRejection, string>;