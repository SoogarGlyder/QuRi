import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AuthContext } from "@/features/auth/services/guard.service";
import { loadStudentReport } from "@/features/report/services/student-report.service";
import { BRANCH_ID } from "@/features/users/constants/branch.const";
import { TEACHER_RANK, USER_ROLE } from "@/features/users/constants/users.const";

const mocks = vi.hoisted(() => ({
  findStudentReportProfile: vi.fn(),
  findPersonLabels: vi.fn(),
  findSessionsInRange: vi.fn(),
}));

vi.mock("@/features/users", () => ({
  findStudentReportProfile: mocks.findStudentReportProfile,
  findPersonLabels: mocks.findPersonLabels,
}));
vi.mock("@/features/attendance", async () => ({
  findSessionsInRange: mocks.findSessionsInRange,
  buildSessionBranchCodes: (await import("@/features/attendance/constants/legacy-data.const")).buildSessionBranchCodes,
}));
vi.mock("@/features/schedule", async () => ({
  canViewClass: (await import("@/features/schedule/services/schedule-policy.service")).canViewClass,
}));

const BRANCH = BRANCH_ID.CPT;
const PROFILE = {
  id: "s1", name: "Budi", participantId: "P1", studentClass: "10-1", studyDays: "Senin, Rabu, Jumat",
  sessionHour: "Sesi 1 Reguler (14:30 - 16:00)", totalExp: 120, badgeCount: 2, branchCode: BRANCH,
};
const REQUEST = { id: "s1", month: 10, year: 2026 };

function actor(overrides: Partial<AuthContext> = {}): AuthContext {
  return { userId: "a1", role: USER_ROLE.ADMIN.id, rank: undefined, branchCode: BRANCH, assignedClasses: [], ...overrides };
}

function row(overrides: Record<string, unknown>) {
  return {
    id: "x", studentId: "s1", studentName: "Budi", sessionType: "kelas", subjectName: "Matematika",
    startTime: new Date("2026-10-05T07:35:00.000Z"), endTime: new Date("2026-10-05T09:00:00.000Z"), status: "selesai",
    notes: null, lateMinutes: 0, extraConsulMinutes: 0, testScore: null, scheduleId: null,
    companionTeacherId: null, companionTeacherName: null, ...overrides,
  };
}

describe("loadStudentReport", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.findStudentReportProfile.mockResolvedValue(PROFILE);
    mocks.findPersonLabels.mockResolvedValue(new Map());
    mocks.findSessionsInRange.mockResolvedValue({ rows: [], isTruncated: false });
  });

  it("asks only for students inside the actor's branch, and answers 'not found' for anyone else", async () => {
    mocks.findStudentReportProfile.mockResolvedValue(null);

    expect(await loadStudentReport(actor(), REQUEST)).toEqual({ status: "not_found" });
    expect(mocks.findStudentReportProfile).toHaveBeenCalledWith({ studentId: "s1", branchFilter: { branchCode: BRANCH } });
    expect(mocks.findSessionsInRange).not.toHaveBeenCalled();
  });

  it("denies a homeroom teacher for a student outside the supervised classes", async () => {
    const homeroom = actor({ role: USER_ROLE.TEACHER.id, rank: TEACHER_RANK.HOMEROOM, assignedClasses: ["10-2"] });

    expect(await loadStudentReport(homeroom, REQUEST)).toEqual({ status: "denied" });
    expect(mocks.findSessionsInRange).not.toHaveBeenCalled();
  });

  it("reads the calendar month, finished sessions only, oldest first", async () => {
    await loadStudentReport(actor(), REQUEST);

    expect(mocks.findSessionsInRange).toHaveBeenCalledWith({
      studentIds: ["s1"],
      branchCodes: [BRANCH, BRANCH_ID.CENTER],
      range: { start: new Date("2026-09-30T17:00:00.000Z"), end: new Date("2026-10-31T16:59:59.999Z") },
      limit: 1_000,
      order: "oldest_first",
      excludeOngoing: true,
    });
  });

  it("splits classes from consultations and builds the profile with the correct fields", async () => {
    mocks.findSessionsInRange.mockResolvedValue({
      rows: [row({ id: "c1" }), row({ id: "k1", sessionType: "konsul" })],
      isTruncated: false,
    });

    const outcome = await loadStudentReport(actor(), REQUEST);

    expect(outcome.status).toBe("ok");
    if (outcome.status !== "ok") return;
    expect(outcome.report.classes.map(({ _id }) => _id)).toEqual(["c1"]);
    expect(outcome.report.counseling.map(({ _id }) => _id)).toEqual(["k1"]);
    expect(outcome.report.classes[0]).toMatchObject({ studentId: "s1", startTime: "2026-10-05T07:35:00.000Z" });
    expect(outcome.report.profile).toMatchObject({
      name: "Budi", participantId: "P1", studentIdNumber: "P1", classSchedule: "Senin, Rabu, Jumat",
      classTime: "Sesi 1 Reguler (14:30 - 16:00)", totalExp: 120, badgeCount: 2,
    });
  });
});