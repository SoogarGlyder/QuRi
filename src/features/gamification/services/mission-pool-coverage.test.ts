import { describe, expect, it } from "vitest";

import { GAMIFICATION } from "@/features/gamification/constants/gamification.const";
import {
  resolveAchievedMissionCodes,
  type MissionEvent,
} from "@/features/gamification/services/mission-rules.service";

// Peristiwa "terbaik" yang mungkin: pagi hari, konsul panjang sampai malam, banyak mapel.
const BEST_CASE_EVENTS: readonly MissionEvent[] = [
  { kind: "class_attended" },
  { kind: "arrived", at: new Date("2026-10-05T03:00:00.000Z") }, // 10:00 WIB
  {
    kind: "consultation_finished",
    durationMinutes: 600,
    endedAt: new Date("2026-10-05T13:00:00.000Z"), // 20:00 WIB
    distinctSubjectCount: 10,
  },
];

describe("mission pool", () => {
  // Menjaga X4 tidak terulang: misi tanpa pemicu membuat sebagian hari siswa mustahil diselesaikan.
  it("has a trigger for every mission in the pool", () => {
    const reachable = new Set(BEST_CASE_EVENTS.flatMap((event) => resolveAchievedMissionCodes(event)));
    const unreachable = GAMIFICATION.MISSION_POOL
      .map(({ missionCode }) => missionCode)
      .filter((code) => !reachable.has(code));

    expect(unreachable).toEqual([]);
  });

  it("offers enough distinct missions for a day, with sane rewards", () => {
    const codes = GAMIFICATION.MISSION_POOL.map(({ missionCode }) => missionCode);

    expect(new Set(codes).size).toBe(codes.length);
    expect(codes.length).toBeGreaterThanOrEqual(GAMIFICATION.MISSION_COUNT_PER_DAY);
    GAMIFICATION.MISSION_POOL.forEach(({ target, expBonus }) => {
      expect(target).toBeGreaterThan(0);
      expect(expBonus).toBeGreaterThan(0);
    });
  });
});