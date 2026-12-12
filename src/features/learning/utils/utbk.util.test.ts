// learning/utils/utbk.util.test.ts
import { describe, expect, it } from "vitest";

import { daysUntilEvent, isUtbkCandidate } from "@/features/learning/utils/utbk.util";

describe("isUtbkCandidate", () => {
  it.each([["12A-1", true], ["12A-2", true], ["Alumni", true], ["11A-1", false], ["OSN MAT", false], ["10-2", false], [null, false]])("%s → %s", (className, expected) => {
    expect(isUtbkCandidate(className)).toBe(expected);
  });
});

describe("daysUntilEvent", () => {
  const NOW = new Date("2026-12-05T03:00:00.000Z");

  it("rounds up to whole days, and is null once the event is over or the date is bad", () => {
    expect(daysUntilEvent("2026-12-10T03:00:00.000Z", NOW)).toBe(5);
    expect(daysUntilEvent("2026-12-05T04:00:00.000Z", NOW)).toBe(1);
    expect(daysUntilEvent("2026-04-21T00:00:00+07:00", NOW)).toBeNull();
    expect(daysUntilEvent("bukan tanggal", NOW)).toBeNull();
  });
});