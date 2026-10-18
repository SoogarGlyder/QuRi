import { describe, expect, it } from "vitest";

import { GAMIFICATION } from "@/features/gamification/constants/gamification.const";
import { LEADERBOARD_FALLBACK } from "@/features/gamification/constants/leaderboard.const";
import {
  buildLeaderboardEntries,
  determineRankTitle,
  joinStandings,
  splitMinutes,
} from "@/features/gamification/services/leaderboard-ranking.service";

const SORTED_TITLES = [...GAMIFICATION.RANK_TITLES].sort((first, second) => second.minHours - first.minHours);

describe("determineRankTitle", () => {
  it("gives every title exactly from its threshold hour", () => {
    GAMIFICATION.RANK_TITLES.forEach(({ minHours, title }) => {
      expect(determineRankTitle(minHours)).toBe(title);
    });
  });

  it("keeps the lower title one hour below a threshold", () => {
    SORTED_TITLES.slice(0, -1).forEach((entry, index) => {
      expect(determineRankTitle(entry.minHours - 1)).toBe(SORTED_TITLES[index + 1]?.title);
    });
  });

  it("falls back to the lowest title for impossible hours", () => {
    expect(determineRankTitle(-3)).toBe(SORTED_TITLES.at(-1)?.title);
  });
});

describe("splitMinutes", () => {
  it.each([
    [0, 0, 0],
    [59, 0, 59],
    [60, 1, 0],
    [125, 2, 5],
    [-5, 0, 0],
    [90.9, 1, 30],
  ])("%s minutes → %sh %sm", (total, hours, minutes) => {
    expect(splitMinutes(total)).toEqual({ hours, minutes });
  });
});

describe("joinStandings", () => {
  const CANDIDATES = [
    { id: "s1", name: "Budi", studentClass: "10-1" },
    { id: "s2", name: "  ", studentClass: null },
  ];

  it("keeps the order of the rows and drops rows without an eligible student", () => {
    const standings = joinStandings(
      [
        { studentId: "ghost", totalMinutes: 500 },
        { studentId: "s2", totalMinutes: 300 },
        { studentId: "s1", totalMinutes: 120 },
      ],
      CANDIDATES,
    );

    expect(standings.map(({ studentId }) => studentId)).toEqual(["s2", "s1"]);
  });

  it("applies the display fallbacks for a missing name or class", () => {
    expect(joinStandings([{ studentId: "s2", totalMinutes: 30 }], CANDIDATES)).toEqual([
      {
        studentId: "s2",
        name: LEADERBOARD_FALLBACK.STUDENT_NAME,
        studentClass: LEADERBOARD_FALLBACK.STUDENT_CLASS,
        totalMinutes: 30,
      },
    ]);
  });

  it("returns nothing when there are no rows", () => {
    expect(joinStandings([], CANDIDATES)).toEqual([]);
  });
});

describe("buildLeaderboardEntries", () => {
  const STANDINGS = [
    { studentId: "s2", name: "Ani", studentClass: "10-2", totalMinutes: 125 },
    { studentId: "s1", name: "Budi", studentClass: "10-1", totalMinutes: 90 },
  ];

  it("numbers the entries from one, splits the time, and picks the title from the hours", () => {
    expect(buildLeaderboardEntries(STANDINGS, "nobody")).toEqual([
      { ...STANDINGS[0], rank: 1, hours: 2, minutes: 5, rankTitle: determineRankTitle(2), isCurrentUser: false },
      { ...STANDINGS[1], rank: 2, hours: 1, minutes: 30, rankTitle: determineRankTitle(1), isCurrentUser: false },
    ]);
  });

  it("marks only the viewer's own row", () => {
    expect(buildLeaderboardEntries(STANDINGS, "s1").map(({ isCurrentUser }) => isCurrentUser)).toEqual([false, true]);
  });
});