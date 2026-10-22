import { describe, expect, it } from "vitest";

import { SESSION_STATUS, SESSION_TYPE } from "@/features/attendance/constants/attendance.const";
import {
  calculateCompleteAttendance,
  categorizeStudentSchedules,
  computeAttendanceRecords,
  type CalculatorSchedule,
  type CalculatorSession,
  type CalculatorStudent,
} from "@/features/attendance/services/attendance-calculator.service";
import { USER_STATUS } from "@/features/users/constants/users.const";

// 2026-10-05 adalah hari Senin. Kelas 14:30–16:00 WIB.
const END_OF_CLASS = new Date("2026-10-05T09:00:00.000Z"); // 16:00:00 WIB
const ONE_SECOND_AFTER_CLASS = new Date("2026-10-05T09:00:01.000Z");
const BEFORE_CLASS = new Date("2026-10-05T03:00:00.000Z"); // 10:00 WIB
const SESSION_START = new Date("2026-10-05T07:35:00.000Z"); // 14:35 WIB

function buildSchedule(overrides: Partial<CalculatorSchedule> = {}): CalculatorSchedule {
  return {
    _id: "sch-1",
    date: "2026-10-05",
    startTime: "14:30",
    endTime: "16:00",
    subjectName: "Matematika",
    targetClass: "10-1",
    ...overrides,
  };
}

function buildStudent(overrides: Partial<CalculatorStudent> = {}): CalculatorStudent {
  return { _id: "stu-1", name: "Budi", studentClass: "10-1", ...overrides };
}

function buildSession(overrides: Partial<CalculatorSession> = {}): CalculatorSession {
  return {
    _id: "ses-1",
    sessionType: SESSION_TYPE.CLASS,
    subjectName: "Matematika",
    studentId: "stu-1",
    scheduleId: "sch-1",
    startTime: SESSION_START,
    status: SESSION_STATUS.COMPLETED.id,
    ...overrides,
  };
}

function virtualRecordsOf(records: readonly CalculatorSession[]): CalculatorSession[] {
  return records.filter((record) => record.isVirtual === true);
}

describe("calculateCompleteAttendance", () => {
  it("creates an alpa record only after the class has ended", () => {
    const run = (now: Date) =>
      virtualRecordsOf(calculateCompleteAttendance([], [buildSchedule()], [buildStudent()], now));

    expect(run(END_OF_CLASS)).toHaveLength(0);
    expect(run(ONE_SECOND_AFTER_CLASS)).toHaveLength(1);
    expect(run(ONE_SECOND_AFTER_CLASS)[0]).toMatchObject({
      _id: "virtual_sch-1_stu-1",
      isVirtual: true,
      status: SESSION_STATUS.ALPA.id,
      startTime: new Date("2026-10-05T07:30:00.000Z"),
    });
  });

  it("does not create alpa for a student with a session linked to the schedule", () => {
    const records = calculateCompleteAttendance(
      [buildSession()],
      [buildSchedule()],
      [buildStudent()],
      ONE_SECOND_AFTER_CLASS,
    );

    expect(virtualRecordsOf(records)).toHaveLength(0);
  });

  it("does not let a session linked to one schedule hide a second schedule of the same subject and day", () => {
    const secondClass = buildSchedule({ _id: "sch-2", startTime: "16:00", endTime: "17:30" });

    const records = calculateCompleteAttendance(
      [buildSession()],
      [buildSchedule(), secondClass],
      [buildStudent()],
      new Date("2026-10-05T10:30:01.000Z"), // 17:30:01 WIB
    );

    expect(virtualRecordsOf(records).map((record) => record._id)).toEqual(["virtual_sch-2_stu-1"]);
  });

  it("lets a manual record without a schedule link cover the matching subject and day", () => {
    const manualRecord = buildSession({ scheduleId: null, status: SESSION_STATUS.SICK.id });

    const records = calculateCompleteAttendance(
      [manualRecord],
      [buildSchedule()],
      [buildStudent()],
      ONE_SECOND_AFTER_CLASS,
    );

    expect(virtualRecordsOf(records)).toHaveLength(0);
  });

  it("falls back to subject and day for sessions linked to a schedule that no longer exists", () => {
    const orphanedSession = buildSession({ scheduleId: "deleted-schedule" });

    const records = calculateCompleteAttendance(
      [orphanedSession],
      [buildSchedule()],
      [buildStudent()],
      ONE_SECOND_AFTER_CLASS,
    );

    expect(virtualRecordsOf(records)).toHaveLength(0);
  });

  it("ignores consultation sessions", () => {
    const consultation = buildSession({ sessionType: SESSION_TYPE.CONSULTATION });

    const records = calculateCompleteAttendance(
      [consultation],
      [buildSchedule()],
      [buildStudent()],
      ONE_SECOND_AFTER_CLASS,
    );

    expect(records.some((record) => record._id === "ses-1")).toBe(false);
    expect(virtualRecordsOf(records)).toHaveLength(1);
  });

  it("creates no alpa for schedules before the student was enrolled", () => {
    const run = (createdAt: string) =>
      virtualRecordsOf(
        calculateCompleteAttendance([], [buildSchedule()], [buildStudent({ createdAt })], ONE_SECOND_AFTER_CLASS),
      );

    expect(run("2026-10-06T01:00:00.000Z")).toHaveLength(0); // terdaftar 6 Okt (WIB)
    expect(run("2026-10-05T01:00:00.000Z")).toHaveLength(1); // terdaftar pagi di hari kelas
  });

  it("skips inactive students and students of other classes", () => {
    const students = [
      buildStudent({ _id: "inactive", status: USER_STATUS.INACTIVE }),
      buildStudent({ _id: "other-class", studentClass: "10-2" }),
    ];

    expect(
      virtualRecordsOf(calculateCompleteAttendance([], [buildSchedule()], students, ONE_SECOND_AFTER_CLASS)),
    ).toHaveLength(0);
  });

  it("identifies students given as objects with an _id", () => {
    const objectId = { toString: () => "stu-1" };
    const records = calculateCompleteAttendance(
      [buildSession({ studentId: { _id: objectId, name: "Budi" } })],
      [buildSchedule()],
      [buildStudent({ _id: objectId })],
      ONE_SECOND_AFTER_CLASS,
    );

    expect(virtualRecordsOf(records)).toHaveLength(0);
  });

  it("sorts newest first and puts rows with an invalid start time last", () => {
    const records = calculateCompleteAttendance(
      [
        buildSession({ _id: "old", startTime: new Date("2026-10-01T07:00:00.000Z") }),
        buildSession({ _id: "broken", startTime: "not-a-date" }),
        buildSession({ _id: "new", startTime: new Date("2026-10-04T07:00:00.000Z") }),
      ],
      [],
      [],
      ONE_SECOND_AFTER_CLASS,
    );

    expect(records.map((record) => record._id)).toEqual(["new", "old", "broken"]);
  });
});

describe("computeAttendanceRecords", () => {
  it("reports schedules with invalid dates or times instead of ignoring them", () => {
    const { skippedSchedules, records } = computeAttendanceRecords(
      [],
      [
        buildSchedule({ _id: "bad-time", endTime: "8:00" }),
        buildSchedule({ _id: "bad-date", date: "not-a-date" }),
      ],
      [buildStudent()],
      ONE_SECOND_AFTER_CLASS,
    );

    expect(skippedSchedules).toEqual([
      { scheduleId: "bad-time", reason: "INVALID_TIME" },
      { scheduleId: "bad-date", reason: "INVALID_DATE" },
    ]);
    expect(records).toHaveLength(0);
  });
});

describe("categorizeStudentSchedules", () => {
  const PERIOD = ["2026-10-01", "2026-10-31"] as const;

  it("keeps an upcoming schedule active, with no related session", () => {
    const result = categorizeStudentSchedules([buildSchedule()], [], ...PERIOD, BEFORE_CLASS);

    expect(result.activeSchedules).toHaveLength(1);
    expect(result.activeSchedules[0]).toMatchObject({ relatedSession: null, isExpired: false });
  });

  it("moves an expired schedule to completed even when nobody attended", () => {
    const result = categorizeStudentSchedules([buildSchedule()], [], ...PERIOD, ONE_SECOND_AFTER_CLASS);

    expect(result.completedSchedules[0]).toMatchObject({ isExpired: true, relatedSession: null });
  });

  it("moves an upcoming schedule to completed once its session is completed", () => {
    const result = categorizeStudentSchedules([buildSchedule()], [buildSession()], ...PERIOD, BEFORE_CLASS);

    expect(result.completedSchedules).toHaveLength(1);
    expect(result.activeSchedules).toHaveLength(0);
  });

  it("prefers the completed session when a schedule has several", () => {
    const result = categorizeStudentSchedules(
      [buildSchedule()],
      [
        buildSession({ _id: "done", status: SESSION_STATUS.COMPLETED.id }),
        buildSession({
          _id: "ongoing-later",
          status: SESSION_STATUS.ONGOING.id,
          startTime: new Date("2026-10-05T08:00:00.000Z"),
        }),
      ],
      ...PERIOD,
      BEFORE_CLASS,
    );

    expect(result.completedSchedules[0]?.relatedSession?._id).toBe("done");
  });

  it("does not attach a session linked to another schedule of the same subject and day", () => {
    const secondClass = buildSchedule({ _id: "sch-2", startTime: "16:00", endTime: "17:30" });

    const result = categorizeStudentSchedules(
      [buildSchedule(), secondClass],
      [buildSession()],
      ...PERIOD,
      BEFORE_CLASS,
    );

    expect(result.activeSchedules.map(({ item }) => item._id)).toEqual(["sch-2"]);
    expect(result.activeSchedules[0]?.relatedSession).toBeNull();
  });

  it("matches sessions without a link by subject and day", () => {
    const result = categorizeStudentSchedules(
      [buildSchedule()],
      [buildSession({ scheduleId: null })],
      ...PERIOD,
      BEFORE_CLASS,
    );

    expect(result.completedSchedules[0]?.relatedSession?._id).toBe("ses-1");
  });

  it("includes the period boundaries and excludes days outside them", () => {
    const schedules = [
      buildSchedule({ _id: "first", date: "2026-10-01" }),
      buildSchedule({ _id: "last", date: "2026-10-31" }),
      buildSchedule({ _id: "outside", date: "2026-11-01" }),
    ];

    const result = categorizeStudentSchedules(schedules, [], ...PERIOD, BEFORE_CLASS);
    const ids = [...result.activeSchedules, ...result.completedSchedules].map(({ item }) => item._id);

    expect(ids.sort()).toEqual(["first", "last"]);
  });

  it("keeps a schedule with an invalid end time active and reports it", () => {
    const result = categorizeStudentSchedules(
      [buildSchedule({ _id: "broken", endTime: "8:00" })],
      [],
      ...PERIOD,
      ONE_SECOND_AFTER_CLASS,
    );

    expect(result.activeSchedules).toHaveLength(1);
    expect(result.invalidScheduleIds).toEqual(["broken"]);
  });

  it("rejects period bounds that are not date keys", () => {
    expect(() => categorizeStudentSchedules([], [], "05-10-2026", "2026-10-31")).toThrow(RangeError);
  });
});

describe("cross-branch protection", () => {
  const NOW = new Date("2026-10-06T00:00:00.000Z");
  const schedule = { _id: "sch-1", date: "2026-10-05", startTime: "14:30", endTime: "16:00", subjectName: "Matematika", targetClass: "10-1", branchCode: "010101" };
  const students = [
    { _id: "s-a", name: "Ani", studentClass: "10-1", branchCode: "010101" },
    { _id: "s-b", name: "Budi", studentClass: "10-1", branchCode: "010401" },
    { _id: "s-c", name: "Cici", studentClass: "10-1" },
  ];

  it("creates an absence only for students of the schedule's branch (or without a branch)", () => {
    const { records } = computeAttendanceRecords([], [schedule], students, NOW);

    expect(records.map((record) => String((record.studentId as { _id: string })._id)).sort()).toEqual(["s-a", "s-c"]);
  });

  it("keeps the old behavior when the schedule has no branch", () => {
    const { records } = computeAttendanceRecords([], [{ ...schedule, branchCode: undefined }], students, NOW);

    expect(records).toHaveLength(3);
  });
});