import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AuthContext } from "@/features/auth/services/guard.service";
import { loadTeacherReport } from "@/features/report/services/teacher-report.service";
import { BRANCH_ID } from "@/features/users/constants/branch.const";
import { TEACHER_RANK, USER_ROLE } from "@/features/users/constants/users.const";

const mocks = vi.hoisted(() => ({
  findTeacherReportProfile: vi.fn(),
  findStudentSummaries: vi.fn(),
  findSchedulesOfTeacher: vi.fn(),
  findLinkedClassSessions: vi.fn(),
  findUnlinkedClassSessions: vi.fn(),
  findConsultationSessionsOfTeacher: vi.fn(),
  findStaffAttendanceInRange: vi.fn(),
}));

vi.mock("@/features/users", () => ({
  findTeacherReportProfile: mocks.findTeacherReportProfile,
  findStudentSummaries: mocks.findStudentSummaries,
}));
vi.mock("@/features/schedule", async () => ({
  findSchedulesOfTeacher: mocks.findSchedulesOfTeacher,
  canViewClass: (await import("@/features/schedule/services/schedule-policy.service")).canViewClass,
}));
vi.mock("@/features/attendance", async () => ({
  findLinkedClassSessions: mocks.findLinkedClassSessions,
  findUnlinkedClassSessions: mocks.findUnlinkedClassSessions,
  findConsultationSessionsOfTeacher: mocks.findConsultationSessionsOfTeacher,
  findStaffAttendanceInRange: mocks.findStaffAttendanceInRange,
  buildSessionBranchCodes: (await import("@/features/attendance/constants/legacy-data.const")).buildSessionBranchCodes,
}));

const BRANCH = BRANCH_ID.CPT;
const REQUEST = { id: "t1", month: 10, year: 2026 };
const PROFILE = {
  id: "t1", name: "Bu Sari", participantId: "P9", teacherCode: "SARI01", rank: TEACHER_RANK.FULL_TIME,
  assignedClasses: [], branchCode: BRANCH,
};
const SCHEDULE = {
  id: "sch-1", branchCode: BRANCH, teacherId: "t1", teacherName: "Bu Sari", teacherCode: "SARI01",
  date: new Date("2026-10-05T00:00:00.000Z"), targetClass: "10-1", subjectName: "Matematika", meetingNumber: 3,
  startTime: "14:30", endTime: "16:00", chapter: "Bab 1", subChapter: null, boardGallery: [], groupPhoto: null,
};
const LINKED = {
  id: "x1", studentId: "s1", studentName: "Budi", scheduleId: "sch-1", subjectName: "Matematika",
  startTime: new Date("2026-10-05T07:35:00.000Z"), endTime: new Date("2026-10-05T09:00:00.000Z"), extraConsulMinutes: 30,
};

function actor(overrides: Partial<AuthContext> = {}): AuthContext {
  return { userId: "a1", role: USER_ROLE.ADMIN.id, rank: undefined, branchCode: BRANCH, assignedClasses: [], ...overrides };
}

describe("loadTeacherReport", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.findTeacherReportProfile.mockResolvedValue(PROFILE);
    mocks.findSchedulesOfTeacher.mockResolvedValue([SCHEDULE]);
    mocks.findLinkedClassSessions.mockResolvedValue([LINKED]);
    mocks.findUnlinkedClassSessions.mockResolvedValue([]);
    mocks.findConsultationSessionsOfTeacher.mockResolvedValue([]);
    mocks.findStaffAttendanceInRange.mockResolvedValue([]);
    mocks.findStudentSummaries.mockResolvedValue(new Map([["s1", { name: "Budi", studentClass: "10-1" }]]));
  });

  it.each([
    ["an academic staff teacher", actor({ role: USER_ROLE.TEACHER.id, rank: TEACHER_RANK.ACADEMIC_STAFF })],
    ["a homeroom teacher", actor({ role: USER_ROLE.TEACHER.id, rank: TEACHER_RANK.HOMEROOM })],
    ["an admin of another branch", actor({ branchCode: BRANCH_ID.KBY })],
  ])("denies payroll data to %s before reading any schedule", async (_label, who) => {
    expect(await loadTeacherReport(who, REQUEST)).toEqual({ status: "denied" });
    expect(mocks.findSchedulesOfTeacher).not.toHaveBeenCalled();
  });

  it("answers 'not found' for a teacher outside the actor's scope", async () => {
    mocks.findTeacherReportProfile.mockResolvedValue(null);

    expect(await loadTeacherReport(actor(), REQUEST)).toEqual({ status: "not_found" });
  });

  it("reads the staff cutoff period (29th to 28th, Jakarta time) for every source", async () => {
    await loadTeacherReport(actor(), REQUEST);
    const range = { start: new Date("2026-09-28T17:00:00.000Z"), end: new Date("2026-10-28T16:59:59.999Z") };

    expect(mocks.findSchedulesOfTeacher).toHaveBeenCalledWith({ teacherId: "t1", range, includeMedia: false });
    expect(mocks.findStaffAttendanceInRange).toHaveBeenCalledWith({
      teacherId: "t1", branchCodes: [BRANCH, BRANCH_ID.CENTER], range, order: "oldest_first",
    });
    expect(mocks.findUnlinkedClassSessions).toHaveBeenCalledWith({
      branchCodes: [BRANCH, BRANCH_ID.CENTER], range, subjects: ["Matematika"],
    });
  });

  it("does not look for class sessions when the teacher has no schedules", async () => {
    mocks.findSchedulesOfTeacher.mockResolvedValue([]);

    const outcome = await loadTeacherReport(actor(), REQUEST);

    expect(outcome.status === "ok" && outcome.report.classes).toEqual([]);
    expect(mocks.findLinkedClassSessions).not.toHaveBeenCalled();
    expect(mocks.findUnlinkedClassSessions).not.toHaveBeenCalled();
  });

  it("computes the extra class minutes from extraConsulMinutes and lists the students behind them", async () => {
    const outcome = await loadTeacherReport(actor(), REQUEST);

    expect(outcome.status).toBe("ok");
    if (outcome.status !== "ok") return;
    expect(outcome.report.classes[0]).toMatchObject({ _id: "sch-1", status: "selesai", extraMinutes: 30 });
    expect(outcome.report.extraCounselingStudents).toEqual([
      expect.objectContaining({
        _id: "x1", scheduleId: "sch-1", extraConsulMinutes: 30, extraMinutes: 30,
        studentId: { _id: "s1", name: "Budi", studentClass: "10-1" },
      }),
    ]);
  });

  it("reports a malformed schedule and still builds the rest of the report", async () => {
    mocks.findSchedulesOfTeacher.mockResolvedValue([{ ...SCHEDULE, id: "bad", startTime: "8:00" }, SCHEDULE]);

    const outcome = await loadTeacherReport(actor(), REQUEST);

    expect(outcome.status === "ok" && outcome.report.skippedSchedules).toEqual([{ scheduleId: "bad", reason: "INVALID_TIME" }]);
    expect(outcome.status === "ok" && outcome.report.classes.map(({ _id }) => _id)).toEqual(["sch-1"]);
  });

  it("builds the profile with the correct fields and keeps an unfinished staff record open", async () => {
    mocks.findStaffAttendanceInRange.mockResolvedValue([
      { id: "r1", teacherId: "t1", teacherName: "Bu Sari", clockIn: new Date("2026-10-05T01:00:00.000Z"), clockOut: null, workDate: "2026-10-05", totalExtraMinutesDaily: 0 },
    ]);

    const outcome = await loadTeacherReport(actor(), REQUEST);

    expect(outcome.status === "ok" && outcome.report.profile).toMatchObject({
      name: "Bu Sari", participantId: "P9", studentIdNumber: "P9", teacherCode: "SARI01", assignedClasses: [], homeroomClasses: [],
    });
    expect(outcome.status === "ok" && outcome.report.attendance[0]).toMatchObject({
      clockIn: "2026-10-05T01:00:00.000Z", clockOut: null, clockInTime: "2026-10-05T01:00:00.000Z", teacherCode: "SARI01",
    });
  });
});