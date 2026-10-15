// gamification/services/experience.service.ts
import "server-only";

import { createLogger, serializeError } from "@/core/observability/logger";
import { incrementTotalExp } from "@/features/users";

const logger = createLogger("experience.service");

/**
 * Dipanggil HANYA setelah transisi sesi berhasil (itu yang mencegah EXP ganda).
 * Bila penambahan gagal, EXP tidak hilang dari catatan: `earnedExp` pada sesi menyimpan
 * jumlahnya, sehingga bisa direkonsiliasi dari log ini.
 */
export async function awardExperience(input: {
  readonly userId: string;
  readonly amount: number;
  readonly sessionId: string;
}): Promise<boolean> {
  if (input.amount <= 0) return true;

  try {
    await incrementTotalExp(input.userId, input.amount);
    return true;
  } catch (error) {
    logger.error("Failed to award experience points. Reconcile using the session's earnedExp.", {
      ...input,
      error: serializeError(error),
    });
    return false;
  }
}