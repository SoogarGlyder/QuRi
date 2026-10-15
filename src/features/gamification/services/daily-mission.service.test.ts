import { beforeEach, describe, expect, it, vi } from "vitest";

import { GAMIFICATION } from "@/features/gamification/constants/gamification.const";
import { ensureDailyMissionsFor } from "@/features/gamification/services/daily-mission.service";

const mocks = vi.hoisted(() => ({ ensureDailyMissions: vi.fn() }));

vi.mock("@/features/gamification/repositories/student-mission.repository", () => ({
  ensureDailyMissions: mocks.ensureDailyMissions,
}));

const REQUEST = { studentId: "s1", branchCode: "010101", dateKey: "2026-10-05" };

describe("ensureDailyMissionsFor", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.ensureDailyMissions.mockResolvedValue([]);
  });

  it("hands the repository the configured number of distinct missions from the pool", async () => {
    await ensureDailyMissionsFor(REQUEST);

    const { missions } = mocks.ensureDailyMissions.mock.calls[0]?.[0] as {
      missions: readonly { missionCode: string }[];
    };
    const poolCodes = GAMIFICATION.MISSION_POOL.map(({ missionCode }) => missionCode);

    expect(missions).toHaveLength(GAMIFICATION.MISSION_COUNT_PER_DAY);
    expect(new Set(missions.map(({ missionCode }) => missionCode)).size).toBe(missions.length);
    missions.forEach(({ missionCode }) => expect(poolCodes).toContain(missionCode));
  });

  it("passes the request through unchanged", async () => {
    await ensureDailyMissionsFor(REQUEST);

    expect(mocks.ensureDailyMissions).toHaveBeenCalledWith(expect.objectContaining(REQUEST));
  });
});