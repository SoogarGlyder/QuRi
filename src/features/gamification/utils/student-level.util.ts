// gamification/utils/student-level.util.ts
import { GAMIFICATION } from "@/features/gamification/constants/gamification.const";

export interface LevelProgress {
  readonly level: number;
  readonly expIntoLevel: number;
  readonly expPerLevel: number;
  readonly percentage: number;
}

export function calculateLevel(totalExp: number, expPerLevel: number = GAMIFICATION.EXP_PER_LEVEL): LevelProgress {
  const exp = Math.max(0, Math.floor(totalExp));
  const expIntoLevel = exp % expPerLevel;

  return {
    level: Math.floor(exp / expPerLevel) + 1,
    expIntoLevel,
    expPerLevel,
    percentage: Math.round((expIntoLevel / expPerLevel) * 100),
  };
}