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
      /** Jumlah mata pelajaran berbeda pada konsul selesai hari ini (termasuk yang baru selesai). */
      readonly distinctSubjectCount: number;
    };

const MISSION_CODE_SET: ReadonlySet<string> = new Set(
  GAMIFICATION.MISSION_POOL.map(({ missionCode }) => missionCode),
);

export function isMissionCode(value: string): value is MissionCode {
  return MISSION_CODE_SET.has(value);
}

export function getMissionTarget(code: MissionCode): number {
  const mission = GAMIFICATION.MISSION_POOL.find(({ missionCode }) => missionCode === code);
  if (mission === undefined) throw new RangeError(`Unknown mission code: ${code}`);

  return mission.target;
}

/** Semua jam dihitung menurut zona Jakarta, bukan zona server. Setiap kode di pool harus punya pemicu di sini. */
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
        ["MARATON_MAPEL", event.distinctSubjectCount >= getMissionTarget("MARATON_MAPEL")],
      ];

      return candidates.filter(([, isAchieved]) => isAchieved).map(([code]) => code);
    }
  }
}