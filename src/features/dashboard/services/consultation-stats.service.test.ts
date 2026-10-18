import { describe, expect, it } from "vitest";

import {
  calculateConsultationMinutes,
  summarizeConsultations,
} from "@/features/dashboard/services/consultation-stats.service";

const START = new Date("2026-10-05T07:00:00.000Z");
const minutesAfter = (minutes: number): Date => new Date(START.getTime() + minutes * 60_000);

describe("consultation stats", () => {
  it("counts whole session minutes plus the extra minutes", () => {
    expect(calculateConsultationMinutes({ startTime: START, endTime: minutesAfter(45), extraConsulMinutes: 10 })).toBe(55);
    expect(calculateConsultationMinutes({ startTime: START, endTime: new Date(START.getTime() + 59_000), extraConsulMinutes: 0 })).toBe(0);
  });

  it("counts an unfinished session as zero duration and never goes negative", () => {
    expect(calculateConsultationMinutes({ startTime: START, endTime: null, extraConsulMinutes: 5 })).toBe(5);
    expect(calculateConsultationMinutes({ startTime: START, endTime: minutesAfter(-10), extraConsulMinutes: 0 })).toBe(0);
  });

  it("sums the sessions", () => {
    expect(
      summarizeConsultations([
        { startTime: START, endTime: minutesAfter(30), extraConsulMinutes: 0 },
        { startTime: START, endTime: minutesAfter(20), extraConsulMinutes: 10 },
      ]),
    ).toEqual({ totalSessions: 2, totalMinutes: 60 });
    expect(summarizeConsultations([])).toEqual({ totalSessions: 0, totalMinutes: 0 });
  });
});