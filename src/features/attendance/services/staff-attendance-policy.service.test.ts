import { describe, expect, it } from "vitest";

import { ATTENDANCE_CONFIG } from "@/features/attendance/constants/attendance.const";
import {
  decideStaffAction,
  type StaffRecordState,
} from "@/features/attendance/services/staff-attendance-policy.service";

const CLOCK_IN = new Date("2026-10-05T01:00:00.000Z"); // 08:00 WIB
const MINIMUM_MS = ATTENDANCE_CONFIG.MIN_STAFF_SHIFT_MINUTES * 60_000;

function buildRecord(overrides: Partial<StaffRecordState> = {}): StaffRecordState {
  return { id: "rec-1", clockIn: CLOCK_IN, clockOut: null, ...overrides };
}

describe("decideStaffAction", () => {
  it("clocks in on the first scan of the day", () => {
    expect(decideStaffAction(null, CLOCK_IN)).toEqual({ kind: "clock_in" });
  });

  it("refuses to clock out before the minimum shift, down to the second", () => {
    expect(decideStaffAction(buildRecord(), new Date(CLOCK_IN.getTime() + MINIMUM_MS - 1_000))).toEqual({
      kind: "too_soon",
    });
  });

  it("clocks out exactly at the minimum shift and reports the worked minutes", () => {
    expect(decideStaffAction(buildRecord(), new Date(CLOCK_IN.getTime() + MINIMUM_MS))).toEqual({
      kind: "clock_out",
      recordId: "rec-1",
      workedMinutes: ATTENDANCE_CONFIG.MIN_STAFF_SHIFT_MINUTES,
    });
  });

  it("reports a full working day in whole minutes", () => {
    const eightHoursLater = new Date(CLOCK_IN.getTime() + 8 * 60 * 60_000 + 30_000);

    expect(decideStaffAction(buildRecord(), eightHoursLater)).toMatchObject({
      kind: "clock_out",
      workedMinutes: 480,
    });
  });

  it("does nothing once the record has been clocked out", () => {
    const closed = buildRecord({ clockOut: new Date(CLOCK_IN.getTime() + 8 * 60 * 60_000) });

    expect(decideStaffAction(closed, new Date(CLOCK_IN.getTime() + 9 * 60 * 60_000))).toEqual({
      kind: "already_clocked_out",
    });
  });
});