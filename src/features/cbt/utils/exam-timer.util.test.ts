// cbt/utils/exam-timer.util.test.ts
import { describe, expect, it } from "vitest";

import { describeTimeWarning, formatClock, secondsUntil } from "@/features/cbt/utils/exam-timer.util";

describe("secondsUntil", () => {
  it("rounds up, never goes negative, and is zero exactly at the deadline", () => {
    expect(secondsUntil(10_000, 0)).toBe(10);
    expect(secondsUntil(10_000, 9_001)).toBe(1);
    expect(secondsUntil(10_000, 10_000)).toBe(0);
    expect(secondsUntil(10_000, 20_000)).toBe(0);
  });

  it("stays correct after a long pause (a background tab), because it counts from the deadline", () => {
    expect(secondsUntil(600_000, 540_000)).toBe(60);
  });
});

describe("formatClock", () => {
  it.each([[0, "00:00"], [59, "00:59"], [600, "10:00"], [10_800, "180:00"], [-5, "00:00"], [61.9, "01:01"]])("%s → %s", (seconds, expected) => {
    expect(formatClock(seconds)).toBe(expected);
  });
});

describe("describeTimeWarning", () => {
  it("speaks only at the configured moments", () => {
    expect(describeTimeWarning(300)).toBe("Sisa waktu 5 menit.");
    expect(describeTimeWarning(60)).toBe("Sisa waktu 1 menit.");
    expect(describeTimeWarning(30)).toBe("Sisa waktu 30 detik.");
    [299, 59, 31, 0].forEach((seconds) => expect(describeTimeWarning(seconds)).toBeNull());
  });
});