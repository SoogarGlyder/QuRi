import { describe, expect, it } from "vitest";

import {
  buildPayrollClasses,
  calculateExtraClass,
  cleanExtraSubject,
  type PayrollSchedule,
  type PayrollScheduleSource,
  type PayrollSession,
} from "@/features/report/services/payroll-calculator.service";

const SCHEDULE: PayrollSchedule = {
  id: "sch-1",
  targetClass: "10-1",
  subjectName: "Matematika",
  dateKey: "2026-10-05",
  branchCode: "010101",
};
const START = new Date("2026-10-05T07:30:00.000Z"); // 14:30 WIB
const END = new Date("2026-10-05T09:00:00.000Z");

function session(overrides: Partial<PayrollSession> = {}): PayrollSession {
  return {
    id: "x1",
    studentId: "s1",
    studentName: "Budi",
    scheduleId: "sch-1",
    subjectName: "Matematika",
    startTime: START,
    endTime: END,
    extraConsulMinutes: 0,
    studentClass: "10-1",
    studentBranchCode: "010101",
    ...overrides,
  };
}

describe("calculateExtraClass", () => {
  it("takes the largest extra minutes among the sessions linked to a schedule", () => {
    const result = calculateExtraClass([SCHEDULE], [
      session({ id: "a", extraConsulMinutes: 15 }),
      session({ id: "b", extraConsulMinutes: 40 }),
      session({ id: "c", extraConsulMinutes: 0 }),
    ]);

    expect(result.extraBySchedule.get("sch-1")).toBe(40);
    expect(result.extraSessions.map(({ session: match }) => match.id)).toEqual(["a", "b"]);
  });

  it("gives zero when nothing matches, and ignores a session without an end time", () => {
    expect(calculateExtraClass([SCHEDULE], []).extraBySchedule.get("sch-1")).toBe(0);
    expect(calculateExtraClass([SCHEDULE], [session({ endTime: null, extraConsulMinutes: 30 })]).extraBySchedule.get("sch-1")).toBe(0);
  });

  it("does not count a session linked to another schedule", () => {
    expect(calculateExtraClass([SCHEDULE], [session({ scheduleId: "sch-2", extraConsulMinutes: 30 })]).extraBySchedule.get("sch-1")).toBe(0);
  });

  it("matches an unlinked session by branch, Jakarta date, subject (any case), and the student's class", () => {
    const unlinked = session({ scheduleId: null, subjectName: " matematika ", extraConsulMinutes: 20 });

    expect(calculateExtraClass([SCHEDULE], [unlinked]).extraBySchedule.get("sch-1")).toBe(20);
    expect(calculateExtraClass([SCHEDULE], [{ ...unlinked, studentClass: "10-2" }]).extraBySchedule.get("sch-1")).toBe(0);
    expect(calculateExtraClass([SCHEDULE], [{ ...unlinked, studentClass: null }]).extraBySchedule.get("sch-1")).toBe(0);
  });

  it("does not credit an unlinked session of a student from another branch", () => {
    const foreign = session({ scheduleId: null, extraConsulMinutes: 20, studentBranchCode: "010401" });
    const unknown = session({ id: "x2", scheduleId: null, extraConsulMinutes: 20, studentBranchCode: null });

    expect(calculateExtraClass([SCHEDULE], [foreign, unknown]).extraBySchedule.get("sch-1")).toBe(0);
  });

  it("decides the date of an unlinked session in Jakarta, not in UTC", () => {
    const lateEvening = session({ scheduleId: null, extraConsulMinutes: 20, startTime: new Date("2026-10-05T17:30:00.000Z") }); // 6 Okt WIB

    expect(calculateExtraClass([SCHEDULE], [lateEvening]).extraBySchedule.get("sch-1")).toBe(0);
  });
});

describe("buildPayrollClasses", () => {
  const SOURCE: PayrollScheduleSource = {
    id: "sch-1", targetClass: "10-1", date: new Date("2026-10-05T00:00:00.000Z"), subjectName: "Matematika",
    meetingNumber: 3, teacherId: "t1", teacherName: "Bu Sari", teacherCode: "SARI01",
    startTime: "14:30", endTime: "16:00", chapter: "Bab 1", subChapter: null,
  };

  it("marks a class completed when its journal is filled, with start and end in Jakarta time", () => {
    const { classes } = buildPayrollClasses([SOURCE], new Map([["sch-1", 25]]));

    expect(classes[0]).toMatchObject({
      _id: "sch-1", status: "selesai", startTime: "2026-10-05T07:30:00.000Z", endTime: "2026-10-05T09:00:00.000Z", extraMinutes: 25,
    });
  });

  it("leaves a class without a journal pending, without an end time (the pay rule)", () => {
    const { classes } = buildPayrollClasses([{ ...SOURCE, chapter: null }], new Map());

    expect(classes[0]).toMatchObject({ status: "BELUM", endTime: null, extraMinutes: 0 });
  });

  it("skips and reports a schedule with malformed times instead of failing the whole report", () => {
    const { classes, skipped } = buildPayrollClasses(
      [{ ...SOURCE, id: "bad", startTime: "8:00" }, SOURCE],
      new Map(),
    );

    expect(classes.map(({ _id }) => _id)).toEqual(["sch-1"]);
    expect(skipped).toEqual([{ scheduleId: "bad", reason: "INVALID_TIME" }]);
  });
});

describe("cleanExtraSubject", () => {
  it.each([
    ["Matematika (Extra)", "Matematika"],
    ["Fisika", "Fisika"],
    ["  (Extra)", "Umum"],
    [null, "Umum"],
  ])("%j → %j", (input, expected) => {
    expect(cleanExtraSubject(input)).toBe(expected);
  });
});