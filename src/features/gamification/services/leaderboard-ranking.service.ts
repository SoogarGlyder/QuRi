import { GAMIFICATION } from "@/features/gamification/constants/gamification.const";
import { LEADERBOARD_FALLBACK } from "@/features/gamification/constants/leaderboard.const";
import type { LeaderboardCandidate } from "@/features/users";

const MINUTES_PER_HOUR = 60;

/** Baris dari agregasi sesi, SUDAH terurut menurut peringkat (menit menurun, lalu id). */
export interface PointsRow {
  readonly studentId: string;
  readonly totalMinutes: number;
}

/** Bagian yang sama untuk semua penonton, sehingga aman di-cache. */
export interface LeaderboardStanding {
  readonly studentId: string;
  readonly name: string;
  readonly studentClass: string;
  readonly totalMinutes: number;
}

export interface LeaderboardEntry extends LeaderboardStanding {
  readonly rank: number;
  readonly hours: number;
  readonly minutes: number;
  readonly rankTitle: string;
  readonly isCurrentUser: boolean;
}

const RANK_TITLES_BY_THRESHOLD = [...GAMIFICATION.RANK_TITLES].sort(
  (first, second) => second.minHours - first.minHours,
);

export function determineRankTitle(totalHours: number): string {
  const matched = RANK_TITLES_BY_THRESHOLD.find(({ minHours }) => totalHours >= minHours);

  return (
    (matched ?? RANK_TITLES_BY_THRESHOLD.at(-1))?.title ?? LEADERBOARD_FALLBACK.RANK_TITLE
  );
}

export function splitMinutes(totalMinutes: number): { readonly hours: number; readonly minutes: number } {
  const wholeMinutes = Math.max(0, Math.floor(totalMinutes));

  return {
    hours: Math.floor(wholeMinutes / MINUTES_PER_HOUR),
    minutes: wholeMinutes % MINUTES_PER_HOUR,
  };
}

/** Menggabungkan baris poin dengan data siswa. Baris tanpa siswa yang layak dibuang. */
export function joinStandings(
  rows: readonly PointsRow[],
  candidates: readonly LeaderboardCandidate[],
): readonly LeaderboardStanding[] {
  const candidateById = new Map(candidates.map((candidate) => [candidate.id, candidate] as const));

  return rows.flatMap((row) => {
    const candidate = candidateById.get(row.studentId);
    if (candidate === undefined) return [];

    return [
      {
        studentId: row.studentId,
        name: candidate.name.trim() || LEADERBOARD_FALLBACK.STUDENT_NAME,
        studentClass: candidate.studentClass ?? LEADERBOARD_FALLBACK.STUDENT_CLASS,
        totalMinutes: Math.floor(row.totalMinutes),
      },
    ];
  });
}

/** Nomor peringkat berurutan mulai dari 1, menurut urutan masukan. */
export function buildLeaderboardEntries(
  standings: readonly LeaderboardStanding[],
  currentUserId: string,
): readonly LeaderboardEntry[] {
  return standings.map((standing, index) => {
    const { hours, minutes } = splitMinutes(standing.totalMinutes);

    return {
      ...standing,
      rank: index + 1,
      hours,
      minutes,
      rankTitle: determineRankTitle(hours),
      isCurrentUser: standing.studentId === currentUserId,
    };
  });
}