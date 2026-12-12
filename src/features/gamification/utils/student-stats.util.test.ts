// gamification/utils/student-stats.util.test.ts
import { describe, expect, it } from "vitest";

import {
  buildTargetProgress,
  calculateMonthlyStats,
  MONTHLY_TARGET_LADDER,
  pickTarget,
  type StatsHistoryItem,
} from "@/features/gamification/utils/student-stats.util";

const NOW = new Date("2026-10-15T03:00:00.000Z");

function consultation(start: string, minutes: number, subject = "Matematika"): StatsHistoryItem {
  const end = new Date(new Date(start).getTime() + minutes * 60_000).toISOString();

  return { sessionType: "konsul", status: "selesai", startTime: start, endTime: end, subjectName: subject };
}

describe("calculateMonthlyStats", () => {
  const history: StatsHistoryItem[] = [
    consultation("2026-10-05T07:00:00.000Z", 90, "Matematika"),
    consultation("2026-10-06T07:00:00.000Z", 45, "Fisika"),
    consultation("2026-10-07T07:00:00.000Z", 30, "Matematika"),
    consultation("2026-09-20T07:00:00.000Z", 600, "Kimia"), // bulan lain
    { sessionType: "konsul", status: "berjalan", startTime: "2026-10-08T07:00:00.000Z", endTime: null },
    { sessionType: "kelas", status: "selesai", startTime: "2026-10-05T07:30:00.000Z", endTime: "2026-10-05T09:00:00.000Z", extraConsulMinutes: 15 },
    { sessionType: "kelas", status: "selesai", startTime: "2026-10-07T07:30:00.000Z", endTime: "2026-10-07T09:00:00.000Z" },
  ];
  const schedule = [
    { date: "2026-10-05T00:00:00.000Z", targetClass: "10-1" },
    { date: "2026-10-07T00:00:00.000Z", targetClass: "10-1" },
    { date: "2026-10-12T00:00:00.000Z", targetClass: "10-1" },
    { date: "2026-10-30T00:00:00.000Z", targetClass: "10-1" }, // belum lewat
    { date: "2026-10-06T00:00:00.000Z", targetClass: "10-2" }, // kelas lain
  ];

  it("sums this month's finished consultations plus the extra minutes, and ignores other months and running sessions", () => {
    expect(calculateMonthlyStats({ history, schedule, studentClass: "10-1", now: NOW })).toMatchObject({
      counselingHours: 3, // 90 + 45 + 30 + 15
      remainingMinutes: 0,
    });
  });

  it("counts attendance against the schedules of the student's class up to today, capped at 100%", () => {
    expect(calculateMonthlyStats({ history, schedule, studentClass: "10-1", now: NOW })).toMatchObject({
      attendedClassesCount: 2,
      mandatorySchedulesThisMonth: 3,
      attendancePercentage: 67,
    });
    expect(calculateMonthlyStats({ history, schedule: [], studentClass: "10-1", now: NOW }).attendancePercentage).toBe(100);
  });

  it("names the most frequent subject, breaking ties alphabetically, or a dash without consultations", () => {
    expect(calculateMonthlyStats({ history, schedule, studentClass: "10-1", now: NOW }).mostAmbitiousSubject).toBe("Matematika");
    expect(calculateMonthlyStats({ history: [], schedule, studentClass: "10-1", now: NOW }).mostAmbitiousSubject).toBe("-");
  });

  it("decides the month in Jakarta time", () => {
    const lateNight = consultation("2026-09-30T18:00:00.000Z", 60); // 1 Okt 01:00 WIB
    const stats = calculateMonthlyStats({ history: [lateNight], schedule: [], studentClass: null, now: NOW });

    expect(stats).toMatchObject({ counselingHours: 1, remainingMinutes: 0 });
  });
});

describe("targets", () => {
  it.each([
    [0, 5], [4, 5], [5, 10], [9, 10], [10, 20], [29, 30], [30, 50], [50, 50], [99, 50],
  ])("%s hours → target %s", (value, target) => {
    expect(pickTarget(value, MONTHLY_TARGET_LADDER.COUNSELING_HOURS)).toBe(target);
  });

  it("reports progress capped at the target, with a rounded percentage", () => {
    expect(buildTargetProgress(7, MONTHLY_TARGET_LADDER.STREAK_DAYS)).toEqual({ progress: 7, target: 14, percentage: 50 });
    expect(buildTargetProgress(99, MONTHLY_TARGET_LADDER.COUNSELING_HOURS)).toEqual({ progress: 50, target: 50, percentage: 100 });
    expect(buildTargetProgress(-2, MONTHLY_TARGET_LADDER.STREAK_DAYS)).toMatchObject({ progress: 0, percentage: 0 });
  });
});