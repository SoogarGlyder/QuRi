import "server-only";
import { unstable_cache } from "next/cache";

import { findStudyPointsRanking } from "@/features/attendance";
import type { AuthContext } from "@/features/auth/services/guard.service";
import {
  LEADERBOARD_CACHE_SECONDS,
  LEADERBOARD_LIMIT,
} from "@/features/gamification/constants/leaderboard.const";
import {
  buildLeaderboardEntries,
  joinStandings,
  type LeaderboardEntry,
  type LeaderboardStanding,
} from "@/features/gamification/services/leaderboard-ranking.service";
import {
  resolveLeaderboardScope,
  toBranchFilter,
  type LeaderboardScope,
} from "@/features/gamification/services/leaderboard-scope.service";
import { findActiveStudentsForLeaderboard } from "@/features/users";
import { timeUtil, type DateRange } from "@/shared/utils/time.util";

async function computeStandings(
  scope: LeaderboardScope,
  studentClass: string | undefined,
  range: DateRange,
): Promise<readonly LeaderboardStanding[]> {
  const candidates = await findActiveStudentsForLeaderboard({
    branchFilter: toBranchFilter(scope),
    studentClass,
  });
  if (candidates.length === 0) return [];

  const rows = await findStudyPointsRanking({
    studentIds: candidates.map(({ id }) => id),
    branchScope: scope,
    range,
    limit: LEADERBOARD_LIMIT,
  });

  return joinStandings(rows, candidates);
}

/**
 * Hasil dibagi untuk semua pengguna dengan lingkup, kelas, dan periode yang sama, dan boleh tertinggal
 * paling lama LEADERBOARD_CACHE_SECONDS. Otorisasi dilakukan DI LUAR fungsi ini. Argumen harus dapat
 * diserialisasi (tanggal berupa string ISO) karena menjadi bagian dari kunci cache.
 */
const loadCachedStandings = unstable_cache(
  async (
    scope: LeaderboardScope,
    studentClass: string | null,
    rangeStartIso: string,
    rangeEndIso: string,
  ): Promise<LeaderboardStanding[]> => {
    const standings = await computeStandings(scope, studentClass ?? undefined, {
      start: new Date(rangeStartIso),
      end: new Date(rangeEndIso),
    });

    return [...standings];
  },
  ["monthly-leaderboard"],
  { revalidate: LEADERBOARD_CACHE_SECONDS },
);

/** `studentClass` kosong berarti semua kelas. Periode memakai potongan 29 sampai 28 (zona Jakarta). */
export async function loadMonthlyLeaderboard(
  viewer: Pick<AuthContext, "userId" | "role" | "branchCode">,
  studentClass: string | undefined,
  now: Date = new Date(),
): Promise<readonly LeaderboardEntry[]> {
  const range = timeUtil.getCutoffMonthRange(now);

  const standings = await loadCachedStandings(
    resolveLeaderboardScope(viewer),
    studentClass ?? null,
    range.start.toISOString(),
    range.end.toISOString(),
  );

  return buildLeaderboardEntries(standings, viewer.userId);
}