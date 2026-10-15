import { beforeEach, describe, expect, it, vi } from "vitest";

import { claimDailyMissionReward } from "@/features/gamification/services/mission-claim.service";

const mocks = vi.hoisted(() => ({
  fakeSession: { id: "transaction-session" },
  transaction: vi.fn(),
  connectToDatabase: vi.fn(),
  claimCompletedMission: vi.fn(),
  findMissionClaimState: vi.fn(),
  incrementTotalExp: vi.fn(),
}));

vi.mock("mongoose", () => ({
  default: { connection: { transaction: mocks.transaction } },
}));
vi.mock("@/core/infrastructure/database/mongodb", () => ({
  connectToDatabase: mocks.connectToDatabase,
}));
vi.mock("@/features/gamification/repositories/student-mission.repository", () => ({
  claimCompletedMission: mocks.claimCompletedMission,
  findMissionClaimState: mocks.findMissionClaimState,
}));
vi.mock("@/features/users", () => ({ incrementTotalExp: mocks.incrementTotalExp }));

const NOW = new Date("2026-10-05T07:35:00.000Z");
const INPUT = { studentId: "s1", missionCode: "KONSUL_30" } as const;
const CLAIMED_MISSION = {
  missionCode: "KONSUL_30",
  title: "Konsul minimal 30 menit",
  target: 30,
  expBonus: 40,
  progress: 30,
  isCompleted: true,
  isClaimed: true,
} as const;

describe("claimDailyMissionReward", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.transaction.mockImplementation(
      async (callback: (session: unknown) => Promise<unknown>) => callback(mocks.fakeSession),
    );
    mocks.claimCompletedMission.mockResolvedValue(CLAIMED_MISSION);
    mocks.incrementTotalExp.mockResolvedValue(undefined);
  });

  it("claims today's mission and pays exactly the stored bonus inside the same transaction", async () => {
    const outcome = await claimDailyMissionReward(INPUT, NOW);

    expect(outcome).toEqual({ status: "claimed", mission: CLAIMED_MISSION });
    expect(mocks.claimCompletedMission).toHaveBeenCalledWith({
      ...INPUT,
      dateKey: "2026-10-05",
      claimedAt: NOW,
      session: mocks.fakeSession,
    });
    expect(mocks.incrementTotalExp).toHaveBeenCalledTimes(1);
    expect(mocks.incrementTotalExp).toHaveBeenCalledWith("s1", 40, mocks.fakeSession);
    expect(mocks.findMissionClaimState).not.toHaveBeenCalled();
  });

  it("pays nothing and explains why when the conditional claim matches nothing", async () => {
    mocks.claimCompletedMission.mockResolvedValue(null);
    mocks.findMissionClaimState.mockResolvedValue({ isCompleted: true, isClaimed: true });

    const outcome = await claimDailyMissionReward(INPUT, NOW);

    expect(outcome).toEqual({ status: "already_claimed" });
    expect(mocks.incrementTotalExp).not.toHaveBeenCalled();
  });

  it.each([
    ["a mission that is not completed", { isCompleted: false, isClaimed: false }, "not_completed"],
    ["a mission that does not exist today", null, "not_found"],
  ])("rejects %s", async (_label, state, reason) => {
    mocks.claimCompletedMission.mockResolvedValue(null);
    mocks.findMissionClaimState.mockResolvedValue(state);

    expect(await claimDailyMissionReward(INPUT, NOW)).toEqual({ status: reason });
    expect(mocks.incrementTotalExp).not.toHaveBeenCalled();
  });

  it("lets an experience failure escape so the transaction rolls the claim back", async () => {
    mocks.incrementTotalExp.mockRejectedValue(new Error("write conflict"));

    await expect(claimDailyMissionReward(INPUT, NOW)).rejects.toThrow("write conflict");
  });

  it("uses the Jakarta day, not the server day, to pick the mission document", async () => {
    // 17:30 UTC pada 5 Okt sudah 00:30 WIB tanggal 6 Okt
    await claimDailyMissionReward(INPUT, new Date("2026-10-05T17:30:00.000Z"));

    expect(mocks.claimCompletedMission).toHaveBeenCalledWith(
      expect.objectContaining({ dateKey: "2026-10-06" }),
    );
  });
});