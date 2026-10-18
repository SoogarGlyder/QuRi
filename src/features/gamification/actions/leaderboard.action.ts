"use server";

import { responseUtil, type ApiResponse } from "@/core/api/response.util";
import { toFieldErrors } from "@/core/api/zod-error.util";
import { authorizeUser } from "@/features/auth/services/guard.service";
import { LEADERBOARD_MESSAGE } from "@/features/gamification/constants/leaderboard.const";
import { classFilterSchema } from "@/features/gamification/schemas/leaderboard.schema";
import type { LeaderboardEntry } from "@/features/gamification/services/leaderboard-ranking.service";
import { loadMonthlyLeaderboard } from "@/features/gamification/services/leaderboard.service";
import { denyGamificationAccess, runGamificationTask } from "./gamification-action-support";

export interface LeaderboardEntryDTO {
  readonly rank: number;
  readonly studentId: string;
  readonly name: string;
  readonly studentClass: string;
  readonly hours: number;
  readonly minutes: number;
  readonly totalMinutes: number;
  readonly rankTitle: string;
  /** Baris milik pengguna yang sedang melihat, untuk disorot di UI. */
  readonly isCurrentUser: boolean;
}

function toLeaderboardEntryDto(entry: LeaderboardEntry): LeaderboardEntryDTO {
  return {
    rank: entry.rank,
    studentId: entry.studentId,
    name: entry.name,
    studentClass: entry.studentClass,
    hours: entry.hours,
    minutes: entry.minutes,
    totalMinutes: entry.totalMinutes,
    rankTitle: entry.rankTitle,
    isCurrentUser: entry.isCurrentUser,
  };
}

/**
 * `classFilter`: nama kelas, atau kosong atau "Semua Kelas" untuk semua kelas. Super admin melihat
 * semua cabang; peran lain hanya cabangnya sendiri. Hasil boleh tertinggal sampai satu menit.
 */
export async function getMonthlyLeaderboard(
  classFilter?: unknown,
): Promise<ApiResponse<LeaderboardEntryDTO[] | null>> {
  const viewer = await authorizeUser();
  if (!viewer) return denyGamificationAccess();

  const parsedFilter = classFilterSchema.safeParse(classFilter);
  if (!parsedFilter.success) {
    return responseUtil.validationError(
      LEADERBOARD_MESSAGE.INVALID_FILTER,
      toFieldErrors(parsedFilter.error),
    );
  }

  return runGamificationTask(
    "load the monthly leaderboard",
    viewer.userId,
    LEADERBOARD_MESSAGE.LOAD_FAILED,
    async (): Promise<ApiResponse<LeaderboardEntryDTO[] | null>> => {
      const entries = await loadMonthlyLeaderboard(viewer, parsedFilter.data);

      return responseUtil.success(LEADERBOARD_MESSAGE.LOADED, entries.map(toLeaderboardEntryDto));
    },
  );
}