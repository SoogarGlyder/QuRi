// shared/utils/display-date.util.test.ts
import { describe, expect, it } from "vitest";

import { formatClock, formatFullDate, formatMinutes, formatMonthYear, minutesBetween } from "@/shared/utils/display-date.util";

const MOMENT = "2026-10-05T07:35:00.000Z"; // 14:35 WIB

describe("display dates (Jakarta time)", () => {
  it("formats a moment in Indonesian, in Jakarta time", () => {
    expect(formatFullDate(MOMENT)).toBe("Senin, 5 Oktober 2026");
    expect(formatMonthYear(MOMENT)).toBe("Oktober 2026");
    expect(formatClock(MOMENT)).toBe("14:35");
  });

  it("decides the day in Jakarta, not in UTC", () => {
    expect(formatFullDate("2026-10-05T18:00:00.000Z")).toBe("Selasa, 6 Oktober 2026");
  });

  it.each([null, undefined, "bukan tanggal"])("shows a dash for %j", (value) => {
    expect(formatFullDate(value)).toBe("-");
    expect(formatMonthYear(value)).toBe("-");
    expect(formatClock(value)).toBe("-");
  });
});

describe("minutes", () => {
  it.each([[0, "0j 0m"], [59, "0j 59m"], [125, "2j 5m"], [-3, "0j 0m"], [90.9, "1j 30m"]])("%s → %s", (total, expected) => {
    expect(formatMinutes(total)).toBe(expected);
  });

  it("counts whole minutes between two moments, and never goes negative or throws", () => {
    expect(minutesBetween(MOMENT, "2026-10-05T09:05:59.000Z")).toBe(90);
    expect(minutesBetween("2026-10-05T09:00:00.000Z", MOMENT)).toBe(0);
    expect(minutesBetween(MOMENT, null)).toBe(0);
    expect(minutesBetween("x", MOMENT)).toBe(0);
  });
});