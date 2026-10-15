// gamification/services/mission-progress.service.ts
import "server-only";

import { createLogger, serializeError } from "@/core/observability/logger";
import { completeMissions } from "@/features/gamification/repositories/student-mission.repository";
import {
  getMissionTarget,
  resolveAchievedMissionCodes,
  type MissionEvent,
} from "@/features/gamification/services/mission-rules.service";

const logger = createLogger("mission-progress.service");

/** Best-effort: kegagalan misi dicatat, tidak boleh menggagalkan absensi yang sudah tersimpan. */
export async function recordMissionEvent(
  studentId: string,
  dateKey: string,
  event: MissionEvent,
): Promise<number> {
  const codes = resolveAchievedMissionCodes(event);
  if (codes.length === 0) return 0;

  try {
    return await completeMissions({
      studentId,
      dateKey,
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