import { describe, expect, it, vi } from "vitest";

import type { MissionCode } from "@/features/gamification/constants/gamification.const";
import { selectDailyMissions } from "@/features/gamification/services/mission-selection.service";
import type { MissionTemplate } from "@/features/gamification/types/mission.type";

function template(missionCode: MissionCode): MissionTemplate {
  return { missionCode, title: missionCode, target: 1, expBonus: 10 };
}

const POOL: readonly MissionTemplate[] = Object.freeze([
  template("HADIR_KELAS"),
  template("KONSUL_30"),
  template("KONSUL_60"),
]);

function sequence(...values: readonly number[]) {
  return vi.fn<(min: number, max: number) => number>().mockImplementation(
    (() => {
      let calls = 0;
      return () => values[calls++] ?? 0;
    })(),
  );
}

describe("selectDailyMissions", () => {
  it("picks distinct missions using the injected source", () => {
    const randomInt = sequence(1, 0);

    const picked = selectDailyMissions(POOL, 2, randomInt);

    expect(picked.map(({ missionCode }) => missionCode)).toEqual(["KONSUL_30", "HADIR_KELAS"]);
  });

  it("draws from the shrinking remainder, never from the full pool again", () => {
    const randomInt = sequence(0, 0);

    selectDailyMissions(POOL, 2, randomInt);

    expect(randomInt.mock.calls).toEqual([[0, 3], [0, 2]]);
  });

  it("returns the whole pool when more missions are requested than exist", () => {
    expect(selectDailyMissions(POOL, 10, sequence(0, 0, 0))).toHaveLength(3);
  });

  it("returns nothing for an empty pool or a non-positive count", () => {
    expect(selectDailyMissions([], 2, sequence())).toEqual([]);
    expect(selectDailyMissions(POOL, 0, sequence())).toEqual([]);
  });

  it("does not modify the pool it was given", () => {
    expect(() => selectDailyMissions(POOL, 2, sequence(2, 1))).not.toThrow(); // POOL dibekukan
    expect(POOL).toHaveLength(3);
  });
});