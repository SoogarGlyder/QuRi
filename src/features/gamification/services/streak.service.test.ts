import { describe, expect, it } from "vitest";

import { calculateStreak, type StreakInput } from "@/features/gamification/services/streak.service";

// 2026-10-06 = Selasa, 2026-10-04 = Minggu
const BASE_INPUT: StreakInput = {
  studiedDateKeys: new Set<string>(),
  holidayDateKeys: new Set<string>(),
  todayDateKey: "2026-10-06",
  maxDays: 366,
  freeWeekday: 0,
};

function streakFor(overrides: Partial<StreakInput>): number {
  return calculateStreak({ ...BASE_INPUT, ...overrides });
}

describe("calculateStreak", () => {
  it("does not break the streak when today has no session yet", () => {
    expect(streakFor({ studiedDateKeys: new Set(["2026-10-05", "2026-10-03"]) })).toBe(2);
  });

  it("counts today when it has a session", () => {
    expect(streakFor({ studiedDateKeys: new Set(["2026-10-06", "2026-10-05"]) })).toBe(2);
  });

  it("skips Sundays and listed holidays", () => {
    expect(
      streakFor({
        studiedDateKeys: new Set(["2026-10-06", "2026-10-03"]),
        holidayDateKeys: new Set(["2026-10-05"]),
      }),
    ).toBe(2);
  });

  it("breaks on the first ordinary day without a session", () => {
    expect(streakFor({ studiedDateKeys: new Set(["2026-10-06", "2026-10-02"]) })).toBe(1);
  });

  it("returns zero when nothing was studied", () => {
    expect(streakFor({})).toBe(0);
  });

  it("never looks back further than maxDays", () => {
    expect(
      streakFor({
        maxDays: 3,
        studiedDateKeys: new Set(["2026-10-06", "2026-10-05", "2026-10-04", "2026-10-03"]),
      }),
    ).toBe(3);
  });
});