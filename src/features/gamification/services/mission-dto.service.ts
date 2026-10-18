import type { MissionCode } from "@/features/gamification/constants/gamification.const";
import type { StoredMission } from "@/features/gamification/schemas/mission.schema";

export interface MissionEntry {
  /** Sama dengan `missionCode` (misi dikenali lewat kodenya). */
  readonly _id: MissionCode;
  readonly missionCode: MissionCode;
  readonly title: string;
  readonly target: number;
  readonly progress: number;
  readonly isCompleted: boolean;
  readonly isClaimed: boolean;
  readonly expBonus: number;
}

export function toMissionEntry(mission: StoredMission): MissionEntry {
  return {
    _id: mission.missionCode,
    missionCode: mission.missionCode,
    title: mission.title,
    target: mission.target,
    progress: mission.progress,
    isCompleted: mission.isCompleted,
    isClaimed: mission.isClaimed,
    expBonus: mission.expBonus,
  };
}