import {
  GAMIFICATION,
  type MissionCode,
} from "@/features/gamification/constants/gamification.const";
import { timeUtil } from "@/shared/utils/time.util";

export type MissionEvent =
  | { readonly kind: "class_attended" }
  | { readonly kind: "arrived"; readonly at: Date }
  | {
      readonly kind: "consultation_finished";
      readonly durationMinutes: number;
      readonly endedAt: Date;
    };

export function getMissionTarget(code: MissionCode): number {
  const mission = GAMIFICATION.MISSION_POOL.find(({ missionCode }) => missionCode === code);
  if (mission === undefined) throw new RangeError(`Unknown mission code: ${code}`);

  return mission.target;
}

/** Semua jam dihitung menurut zona Jakarta, bukan zona server. */
export function resolveAchievedMissionCodes(event: MissionEvent): readonly MissionCode[] {
  switch (event.kind) {
    case "class_attended":
      return ["HADIR_KELAS"];
    case "arrived":
      return timeUtil.getJakartaHour(event.at) < GAMIFICATION.MISSION_RULE.EARLY_ARRIVAL_BEFORE_HOUR
        ? ["DATANG_AWAL"]
        : [];
    case "consultation_finished": {
      const candidates: readonly (readonly [MissionCode, boolean])[] = [
        ["KONSUL_30", event.durationMinutes >= getMissionTarget("KONSUL_30")],
        ["KONSUL_60", event.durationMinutes >= getMissionTarget("KONSUL_60")],
        [
          "KONSUL_MALAM",
          timeUtil.getJakartaHour(event.endedAt) >=
            GAMIFICATION.MISSION_RULE.NIGHT_CONSULTATION_FROM_HOUR,
        ],
      ];

      return candidates.filter(([, isAchieved]) => isAchieved).map(([code]) => code);
    }
  }
}