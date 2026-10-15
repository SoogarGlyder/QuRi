import { describe, expect, it } from "vitest";

import { isDateKey } from "@/shared/utils/date-key.util";
import { timeUtil } from "@/shared/utils/time.util";

describe("isDateKey", () => {
  it("accepts real calendar dates only", () => {
    expect(isDateKey("2026-10-05")).toBe(true);
    expect(isDateKey("2026-02-31")).toBe(false);
    expect(isDateKey("2026-1-5")).toBe(false);
  });
});

describe("timeUtil.buildJakartaDateTime", () => {
  it("builds the instant in Jakarta time", () => {
    expect(timeUtil.buildJakartaDateTime("2026-10-05", "16:00")?.toISOString()).toBe(
      "2026-10-05T09:00:00.000Z",
    );
  });

  it.each([
    ["2026-10-05", "8:00"],
    ["2026-10-05", "24:00"],
    ["2026-02-31", "10:00"],
  ])("returns null for %s %s", (dateKey, time) => {
    expect(timeUtil.buildJakartaDateTime(dateKey, time)).toBeNull();
  });
});

describe("timeUtil.isScheduleExpired", () => {
  const END = new Date("2026-10-05T09:00:00.000Z"); // 16:00 WIB

  it("expires one millisecond after the end time, not before", () => {
    expect(timeUtil.isScheduleExpired("2026-10-05", "16:00", END)).toBe(false);
    expect(timeUtil.isScheduleExpired("2026-10-05", "16:00", new Date(END.getTime() + 1))).toBe(true);
  });

  it("expires schedules of earlier days and keeps later days open", () => {
    expect(timeUtil.isScheduleExpired("2026-10-04", "23:59", END)).toBe(true);
    expect(timeUtil.isScheduleExpired("2026-10-06", "00:01", END)).toBe(false);
  });

  it("does not expire a same-day schedule whose end time is malformed", () => {
    expect(timeUtil.isScheduleExpired("2026-10-05", "8:00", new Date("2026-10-05T16:00:00.000Z"))).toBe(false);
  });
});

describe("timeUtil.getMonthMidpoint", () => {
  it("lands on the 15th in Jakarta regardless of the server timezone", () => {
    expect(timeUtil.getJakartaDateString(timeUtil.getMonthMidpoint(10, 2026))).toBe("2026-10-15");
    expect(timeUtil.getJakartaDateString(timeUtil.getMonthMidpoint(1, 2027))).toBe("2027-01-15");
  });
});