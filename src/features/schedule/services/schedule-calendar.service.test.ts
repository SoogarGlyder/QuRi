import { describe, expect, it } from "vitest";

import { SESSION_HOUR_OPTIONS } from "@/features/learning/constants/academic.const";
import { SESSION_SLOT } from "@/features/schedule/constants/schedule-slot.const";
import {
  generateAcademicCalendar,
  getSessionTime,
} from "@/features/schedule/services/schedule-calendar.service";

const MONDAY = "2026-10-05";
const NOW = new Date("2026-10-07T02:00:00.000Z"); // Rabu 09:00 WIB

describe("getSessionTime", () => {
  it("uses the weekday slots on weekdays and the Saturday slots on Saturday", () => {
    expect(getSessionTime(1, "2026-10-05")).toEqual({ start: "14:30", end: "16:00" });
    expect(getSessionTime("3", "2026-10-07")).toEqual({ start: "17:30", end: "19:00" });
    expect(getSessionTime(1, "2026-10-10")).toEqual({ start: "10:00", end: "11:30" });
  });

  it("decides the weekday in Jakarta, not in UTC", () => {
    // 2026-10-09T18:00Z sudah Sabtu 10 Oktober di Jakarta
    expect(getSessionTime(1, new Date("2026-10-09T18:00:00.000Z"))).toEqual({ start: "10:00", end: "11:30" });
  });

  it.each([0, 4, 1.5, Number.NaN, "x"])("returns null for the session number %s", (sessionNumber) => {
    expect(getSessionTime(sessionNumber, MONDAY)).toBeNull();
  });

  it("returns null for an invalid date", () => {
    expect(getSessionTime(1, "not-a-date")).toBeNull();
  });
});

describe("session slots", () => {
  it.each([
    ["WEEKDAY", "Reguler"],
    ["SATURDAY", "Sabtu"],
  ] as const)("stay in sync with the stored SESSION_HOUR_OPTIONS (%s)", (group, label) => {
    ([1, 2, 3] as const).forEach((sessionNumber) => {
      const { start, end } = SESSION_SLOT[group][sessionNumber];

      expect(SESSION_HOUR_OPTIONS).toContain(`Sesi ${sessionNumber} ${label} (${start} - ${end})`);
    });
  });
});

describe("generateAcademicCalendar", () => {
  it("skips Sundays but still spans the requested calendar days (14 days from Monday = 12 shown)", () => {
    const days = generateAcademicCalendar(MONDAY, 14, NOW);

    expect(days).toHaveLength(12);
    expect(days.map(({ fullDate }) => fullDate)).not.toContain("2026-10-11");
    expect(days[0]).toMatchObject({ fullDate: "2026-10-05", dayName: "Senin", displayDate: "5 Okt" });
  });

  it("marks Saturdays and exactly one today, using the injected clock", () => {
    const days = generateAcademicCalendar(MONDAY, 7, NOW);

    expect(days.filter(({ isSaturday }) => isSaturday).map(({ fullDate }) => fullDate)).toEqual(["2026-10-10"]);
    expect(days.filter(({ isToday }) => isToday).map(({ fullDate }) => fullDate)).toEqual(["2026-10-07"]);
  });

  it("crosses month and year boundaries correctly", () => {
    const days = generateAcademicCalendar("2026-12-28", 7, NOW);

    expect(days.map(({ fullDate }) => fullDate)).toEqual([
      "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02",
    ]);
  });

  it.each(["2026-13-45", "2026-02-31", "05-10-2026", "garbage", ""])("returns nothing for %j", (start) => {
    expect(generateAcademicCalendar(start, 14, NOW)).toEqual([]);
  });

  it("caps the range and treats a bad count as zero", () => {
    expect(generateAcademicCalendar(MONDAY, 100_000, NOW).length).toBeLessThanOrEqual(62);
    expect(generateAcademicCalendar(MONDAY, -3, NOW)).toEqual([]);
    expect(generateAcademicCalendar(MONDAY, Number.NaN, NOW)).toEqual([]);
  });

  it("returns an immutable list", () => {
    expect(Object.isFrozen(generateAcademicCalendar(MONDAY, 7, NOW))).toBe(true);
  });
});