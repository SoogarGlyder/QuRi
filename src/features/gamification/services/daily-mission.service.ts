import "server-only";
import { randomInt } from "node:crypto";

import { GAMIFICATION } from "@/features/gamification/constants/gamification.const";
import { ensureDailyMissions } from "@/features/gamification/repositories/student-mission.repository";
import type { StoredMission } from "@/features/gamification/schemas/mission.schema";
import { selectDailyMissions } from "@/features/gamification/services/mission-selection.service";

interface DailyMissionRequest {
  readonly studentId: string;
  readonly branchCode: string;
  readonly dateKey: string;
}

/**
 * Memastikan dokumen misi hari itu ada, lalu mengembalikan daftarnya. Aman dipanggil berulang dan
 * bersamaan: pemilihan acak hanya dipakai saat dokumen benar-benar baru dibuat.
 */
export function ensureDailyMissionsFor(
  request: DailyMissionRequest,
): Promise<readonly StoredMission[]> {
  const missions = selectDailyMissions(
    GAMIFICATION.MISSION_POOL,
    GAMIFICATION.MISSION_COUNT_PER_DAY,
    (minInclusive, maxExclusive) => randomInt(minInclusive, maxExclusive),
  );

  return ensureDailyMissions({ ...request, missions });
}