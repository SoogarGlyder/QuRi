import { beforeEach, describe, expect, it, vi } from "vitest";

import { recordMissionEvent } from "@/features/gamification/services/mission-progress.service";

const mocks = vi.hoisted(() => ({
  ensureDailyMissionsFor: vi.fn(),
  completeMissions: vi.fn(),
}));

vi.mock("@/core/observability/logger", () => ({
  createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
  serializeError: (error: unknown) => ({ message: String(error) }),
}));
vi.mock("@/features/gamification/services/daily-mission.service", () => ({
  ensureDailyMissionsFor: mocks.ensureDailyMissionsFor,
}));
vi.mock("@/features/gamification/repositories/student-mission.repository", () => ({
  completeMissions: mocks.completeMissions,
}));

const NOW = new Date("2026-10-05T07:35:00.000Z");
const REQUEST = {
  studentId: "s1",
  branchCode: "010101",
  dateKey: "2026-10-05",
  event: { kind: "class_attended" } as const,
};

describe("recordMissionEvent", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.ensureDailyMissionsFor.mockResolvedValue([]);
    mocks.completeMissions.mockResolvedValue(1);
  });

  it("does not touch the database for events that achieve nothing", async () => {
    const lateArrival = { ...REQUEST, event: { kind: "arrived", at: new Date("2026-10-05T10:00:00.000Z") } } as const; // 17:00 WIB

    expect(await recordMissionEvent(lateArrival, NOW)).toBe(0);
    expect(mocks.ensureDailyMissionsFor).not.toHaveBeenCalled();
    expect(mocks.completeMissions).not.toHaveBeenCalled();
  });

  it("creates the day's missions before completing them, so an early scan is never lost", async () => {
    await recordMissionEvent(REQUEST, NOW);

    expect(mocks.ensureDailyMissionsFor).toHaveBeenCalledWith({
      studentId: "s1",
      branchCode: "010101",
      dateKey: "2026-10-05",
    });
    expect(mocks.ensureDailyMissionsFor.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.completeMissions.mock.invocationCallOrder[0] ?? Number.NEGATIVE_INFINITY,
    );
    expect(mocks.completeMissions).toHaveBeenCalledWith({
      studentId: "s1",
      dateKey: "2026-10-05",
      completedAt: NOW,
      missions: [{ code: "HADIR_KELAS", target: 1 }],
    });
  });

  it("swallows failures so an attendance record is never undone by a mission error", async () => {
    mocks.completeMissions.mockRejectedValue(new Error("db down"));

    await expect(recordMissionEvent(REQUEST, NOW)).resolves.toBe(0);
  });
});