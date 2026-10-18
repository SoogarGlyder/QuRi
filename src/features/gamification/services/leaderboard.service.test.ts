import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AuthContext } from "@/features/auth/services/guard.service";
import { LEADERBOARD_LIMIT } from "@/features/gamification/constants/leaderboard.const";
import { determineRankTitle } from "@/features/gamification/services/leaderboard-ranking.service";
import { loadMonthlyLeaderboard } from "@/features/gamification/services/leaderboard.service";
import { BRANCH_ID } from "@/features/users/constants/branch.const";
import { TEACHER_RANK, USER_ROLE } from "@/features/users/constants/users.const";

const mocks = vi.hoisted(() => ({
  findActiveStudentsForLeaderboard: vi.fn(),
  findStudyPointsRanking: vi.fn(),
}));

vi.mock("next/cache", () => ({ unstable_cache: <T>(callback: T): T => callback }));
vi.mock("@/features/users", () => ({
  findActiveStudentsForLeaderboard: mocks.findActiveStudentsForLeaderboard,
}));
vi.mock("@/features/attendance", () => ({ findStudyPointsRanking: mocks.findStudyPointsRanking }));

const MID_PERIOD = new Date("2026-10-06T03:00:00.000Z"); // 10:00 WIB, 6 Okt
const AFTER_CUTOFF = new Date("2026-10-29T03:00:00.000Z"); // 29 Okt: periode baru
const CUTOFF_IN_JAKARTA = new Date("2026-10-28T17:30:00.000Z"); // masih 28 Okt UTC, sudah 29 Okt 00:30 WIB

function viewer(overrides: Partial<AuthContext>): AuthContext {
  return {
    userId: "s1",
    role: USER_ROLE.STUDENT.id,
    rank: undefined,
    branchCode: BRANCH_ID.CPT,
    assignedClasses: [],
    ...overrides,
  };
}

const SUPER_ADMIN = viewer({ userId: "admin", role: USER_ROLE.ADMIN.id, branchCode: BRANCH_ID.CENTER });
const CENTER_TEACHER = viewer({
  userId: "t1",
  role: USER_ROLE.TEACHER.id,
  rank: TEACHER_RANK.ACADEMIC_STAFF,
  branchCode: BRANCH_ID.CENTER,
});

const CANDIDATES = [
  { id: "s1", name: "Budi", studentClass: "10-1" },
  { id: "s2", name: "Ani", studentClass: null },
];

function lastRankingQuery() {
  return mocks.findStudyPointsRanking.mock.calls.at(-1)?.[0] as {
    studentIds: string[];
    branchScope: unknown;
    range: { start: Date; end: Date };
    limit: number;
  };
}

describe("loadMonthlyLeaderboard", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.findActiveStudentsForLeaderboard.mockResolvedValue(CANDIDATES);
    mocks.findStudyPointsRanking.mockResolvedValue([
      { studentId: "s2", totalMinutes: 125 },
      { studentId: "s1", totalMinutes: 90 },
    ]);
  });

  it("ranks the students, adds the display fields, and marks the viewer's own row", async () => {
    const entries = await loadMonthlyLeaderboard(viewer({}), undefined, MID_PERIOD);

    expect(entries).toEqual([
      { rank: 1, studentId: "s2", name: "Ani", studentClass: "N/A", totalMinutes: 125, hours: 2, minutes: 5, rankTitle: determineRankTitle(2), isCurrentUser: false },
      { rank: 2, studentId: "s1", name: "Budi", studentClass: "10-1", totalMinutes: 90, hours: 1, minutes: 30, rankTitle: determineRankTitle(1), isCurrentUser: true },
    ]);
  });

  it("keeps a student inside the viewer's branch, for both the students and their sessions", async () => {
    await loadMonthlyLeaderboard(viewer({}), undefined, MID_PERIOD);

    expect(mocks.findActiveStudentsForLeaderboard).toHaveBeenCalledWith({
      branchFilter: { branchCode: BRANCH_ID.CPT },
      studentClass: undefined,
    });
    expect(lastRankingQuery()).toMatchObject({
      studentIds: ["s1", "s2"],
      branchScope: { kind: "branch", branchCode: BRANCH_ID.CPT },
      limit: LEADERBOARD_LIMIT,
    });
  });

  it("does not widen the view of a teacher coded to the center branch", async () => {
    await loadMonthlyLeaderboard(CENTER_TEACHER, undefined, MID_PERIOD);

    expect(mocks.findActiveStudentsForLeaderboard).toHaveBeenCalledWith(
      expect.objectContaining({ branchFilter: { branchCode: BRANCH_ID.CENTER } }),
    );
  });

  it("lets a super admin see every branch", async () => {
    await loadMonthlyLeaderboard(SUPER_ADMIN, undefined, MID_PERIOD);

    expect(mocks.findActiveStudentsForLeaderboard).toHaveBeenCalledWith(
      expect.objectContaining({ branchFilter: {} }),
    );
    expect(lastRankingQuery().branchScope).toEqual({ kind: "all" });
  });

  it("passes the class filter on to the student lookup", async () => {
    await loadMonthlyLeaderboard(viewer({}), "10-1", MID_PERIOD);

    expect(mocks.findActiveStudentsForLeaderboard).toHaveBeenCalledWith(
      expect.objectContaining({ studentClass: "10-1" }),
    );
  });

  it("skips the session aggregation when no student qualifies", async () => {
    mocks.findActiveStudentsForLeaderboard.mockResolvedValue([]);

    expect(await loadMonthlyLeaderboard(viewer({}), "10-1", MID_PERIOD)).toEqual([]);
    expect(mocks.findStudyPointsRanking).not.toHaveBeenCalled();
  });

  it("uses the cutoff period (29th to 28th) in Jakarta time", async () => {
    await loadMonthlyLeaderboard(viewer({}), undefined, MID_PERIOD);
    expect(lastRankingQuery().range.start.toISOString()).toBe("2026-09-28T17:00:00.000Z"); // 29 Sep 00:00 WIB
    expect(lastRankingQuery().range.end.toISOString()).toBe("2026-10-28T16:59:59.999Z"); // 28 Okt 23:59:59 WIB

    await loadMonthlyLeaderboard(viewer({}), undefined, AFTER_CUTOFF);
    expect(lastRankingQuery().range.start.toISOString()).toBe("2026-10-28T17:00:00.000Z"); // 29 Okt 00:00 WIB
    expect(lastRankingQuery().range.end.toISOString()).toBe("2026-11-28T16:59:59.999Z");
  });

  it("starts the new period at 00:00 Jakarta time, not at 00:00 UTC", async () => {
    await loadMonthlyLeaderboard(viewer({}), undefined, CUTOFF_IN_JAKARTA);

    expect(lastRankingQuery().range.start.toISOString()).toBe("2026-10-28T17:00:00.000Z");
  });
});