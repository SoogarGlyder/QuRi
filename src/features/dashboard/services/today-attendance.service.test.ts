// dashboard/services/today-attendance.service.test.ts
import { describe, expect, it } from "vitest";

import { findTodayAttendance } from "@/features/dashboard/services/today-attendance.service";
import type { TeacherAttendanceEntry } from "@/features/dashboard/types/dashboard.type";

function entry(overrides: Partial<TeacherAttendanceEntry>): TeacherAttendanceEntry {
  return { _id: "r", clockIn: "2026-10-05T01:00:00.000Z", clockOut: null, workDate: "2026-10-05", ...overrides };
}

describe("findTodayAttendance", () => {
  it("returns the record of the work date, even when an older record was never closed", () => {
    const forgotten = entry({ _id: "old", workDate: "2026-10-04", clockIn: "2026-10-04T01:00:00.000Z" });
    const today = entry({ _id: "today" });

    expect(findTodayAttendance([forgotten, today], "2026-10-05")?._id).toBe("today");
    expect(findTodayAttendance([forgotten], "2026-10-05")).toBeNull();
  });

  it("derives the day of an old record without work date from its clock-in, in Jakarta time", () => {
    const legacy = entry({ _id: "legacy", workDate: undefined, clockIn: "2026-10-04T18:00:00.000Z" }); // 5 Okt 01:00 WIB

    expect(findTodayAttendance([legacy], "2026-10-05")?._id).toBe("legacy");
    expect(findTodayAttendance([legacy], "2026-10-04")).toBeNull();
  });

  it("returns null for an empty list", () => {
    expect(findTodayAttendance([], "2026-10-05")).toBeNull();
  });
});