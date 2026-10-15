import type { MissionCode } from "@/features/gamification/constants/gamification.const";

export interface MissionTemplate {
  readonly missionCode: MissionCode;
  readonly title: string;
  readonly target: number;
  readonly expBonus: number;
}