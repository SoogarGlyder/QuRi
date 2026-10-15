import "server-only";

import { createLogger, serializeError } from "@/core/observability/logger";
import { completeMissions } from "@/features/gamification/repositories/student-mission.repository";
import { ensureDailyMissionsFor } from "@/features/gamification/services/daily-mission.service";
import {
  getMissionTarget,
  resolveAchievedMissionCodes,
  type MissionEvent,
} from "@/features/gamification/services/mission-rules.service";

const logger = createLogger("mission-progress.service");

export interface MissionEventRequest {
  readonly studentId: string;
  readonly branchCode: string;
  readonly dateKey: string;
  readonly event: MissionEvent;
}

/**
 * Dokumen misi dibuat dulu bila belum ada, sehingga scan sebelum siswa membuka halaman misi
 * tidak kehilangan progresnya. Best-effort: kegagalan dicatat dan tidak boleh menggagalkan
 * absensi yang sudah tersimpan.
 */
export async function recordMissionEvent(
  { studentId, branchCode, dateKey, event }: MissionEventRequest,
  now: Date = new Date(),
): Promise<number> {
  const codes = resolveAchievedMissionCodes(event);
  if (codes.length === 0) return 0;

  try {
    await ensureDailyMissionsFor({ studentId, branchCode, dateKey });

    return await completeMissions({
      studentId,
      dateKey,
      completedAt: now,
      missions: codes.map((code) => ({ code, target: getMissionTarget(code) })),
    });
  } catch (error) {
    logger.error("Failed to record mission progress.", {
      studentId,
      dateKey,
      eventKind: event.kind,
      error: serializeError(error),
    });
    return 0;
  }
}