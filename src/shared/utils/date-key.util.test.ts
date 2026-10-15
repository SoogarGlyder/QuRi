import { describe, expect, it } from "vitest";

import { addDaysToDateKey, getWeekdayOfDateKey } from "@/shared/utils/date-key.util";

describe("date key utilities", () => {
  it("moves across month, year, and leap-day boundaries", () => {
    expect(addDaysToDateKey("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDaysToDateKey("2028-03-01", -1)).toBe("2028-02-29");
    expect(addDaysToDateKey("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("reads the weekday from the calendar key, not from the server timezone", () => {
    expect(getWeekdayOfDateKey("2026-10-04")).toBe(0); // Minggu
    expect(getWeekdayOfDateKey("2026-10-06")).toBe(2); // Selasa
  });

  it.each(["2026-02-31", "2026-13-01", "26-10-06", "nonsense"])("rejects %s", (key) => {
    expect(() => addDaysToDateKey(key, 1)).toThrow(RangeError);
  });
});