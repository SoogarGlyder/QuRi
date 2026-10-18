import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AuthContext } from "@/features/auth/services/guard.service";
import { loadAdminDashboard } from "@/features/dashboard/services/admin-dashboard.service";
import { BRANCH_ID } from "@/features/users/constants/branch.const";
import { TEACHER_RANK, USER_ROLE } from "@/features/users/constants/users.const";

const mocks = vi.hoisted(() => ({
  findStudentsForDashboard: vi.fn(),
  findPersonLabels: vi.fn(),
  findSessionsInRange: vi.fn(),
  findScheduleSummaries: vi.fn(),
  warn: vi.fn(),
}));

vi.mock("@/core/observability/logger", () => ({
  createLogger: () => ({ info: vi.fn(), warn: mocks.warn, error: vi.fn() }),
}));
vi.mock("@/features/users", () => ({
  findStudentsForDashboard: mocks.findStudentsForDashboard,
  findPersonLabels: mocks.findPersonLabels,
}));
vi.mock("@/features/attendance", async () => ({
  findSessionsInRange: mocks.findSessionsInRange,
  resolveSessionBranchCodes: (await import("@/features/attendance/repositories/study-points.pipeline")).resolveStudyPointsBranchCodes,
}));
vi.mock("@/features/schedule", async () => ({
  findScheduleSummaries: mocks.findScheduleSummaries,
  resolveClassScope: (await import("@/features/schedule/services/schedule-policy.service")).resolveClassScope,
}));

const BRANCH = BRANCH_ID.CPT;
const STUDENT = {
  id: "s1", name: "Budi", username: "budi", participantId: "P1", studentClass: "10-1",
  phoneNumber: "0812", status: "aktif", createdAt: new Date("2026-07-01T00:00:00.000Z"),
};

function actor(overrides: Partial<AuthContext> = {}): AuthContext {
  return { userId: "a1", role: USER_ROLE.ADMIN.id, rank: undefined, branchCode: BRANCH, assignedClasses: [], ...overrides };
}

function sessionRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "ses-1", studentId: "s1", studentName: "Budi", sessionType: "kelas", subjectName: "Matematika",
    startTime: new Date("2026-10-05T07:35:00.000Z"), endTime: new Date("2026-10-05T09:00:00.000Z"),
    status: "selesai", notes: null, lateMinutes: 5, extraConsulMinutes: 10, testScore: 80,
    scheduleId: "sch-1", companionTeacherId: "t1", companionTeacherName: "Bu Sari", ...overrides,
  };
}

function lastQuery() {
  return mocks.findSessionsInRange.mock.calls.at(-1)?.[0] as {
    studentIds: string[]; branchCodes: string[]; range: { start: Date; end: Date }; limit: number;
  };
}

describe("loadAdminDashboard", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.findStudentsForDashboard.mockResolvedValue([STUDENT]);
    mocks.findSessionsInRange.mockResolvedValue({ rows: [sessionRow()], isTruncated: false });
    mocks.findPersonLabels.mockResolvedValue(new Map([["t1", { name: "Sari", teacherCode: "S01" }]]));
    mocks.findScheduleSummaries.mockResolvedValue(
      new Map([["sch-1", { subjectName: "Matematika", chapter: null, date: new Date(), teacherName: "Bu Sari", teacherCode: "S01" }]]),
    );
  });

  it("returns an empty dashboard without querying sessions when there are no students", async () => {
    mocks.findStudentsForDashboard.mockResolvedValue([]);

    expect(await loadAdminDashboard(actor())).toEqual({ history: [], students: [], isTruncated: false });
    expect(mocks.findSessionsInRange).not.toHaveBeenCalled();
  });

  it("scopes a branch admin to the branch (plus the legacy default branch for old sessions)", async () => {
    await loadAdminDashboard(actor());

    expect(mocks.findStudentsForDashboard).toHaveBeenCalledWith({ branchFilter: { branchCode: BRANCH }, classes: null });
    expect(lastQuery().branchCodes).toEqual([BRANCH, BRANCH_ID.CENTER]);
    expect(lastQuery().studentIds).toEqual(["s1"]);
  });

  it("lets only a real super admin load every branch", async () => {
    await loadAdminDashboard(actor({ branchCode: BRANCH_ID.CENTER }));

    expect(mocks.findStudentsForDashboard).toHaveBeenCalledWith({ branchFilter: {}, classes: null });
    expect(lastQuery().branchCodes).toEqual(Object.values(BRANCH_ID));
  });

  it("limits a homeroom teacher to the supervised classes", async () => {
    await loadAdminDashboard(actor({ role: USER_ROLE.TEACHER.id, rank: TEACHER_RANK.HOMEROOM, assignedClasses: ["10-1"] }));

    expect(mocks.findStudentsForDashboard).toHaveBeenCalledWith({ branchFilter: { branchCode: BRANCH }, classes: ["10-1"] });
  });

  it("covers the academic year by default and honours an explicit range, capped at the history limit", async () => {
    await loadAdminDashboard(actor());
    expect(lastQuery().range.start.toISOString()).toBe("2026-06-28T17:00:00.000Z"); // 29 Jun 2026 00:00 WIB
    expect(lastQuery().range.end.toISOString()).toBe("2027-06-28T16:59:59.999Z"); // 28 Jun 2027 23:59 WIB
    expect(lastQuery().limit).toBe(3_000);

    await loadAdminDashboard(actor(), { from: "2026-10-01", to: "2026-10-31" });
    expect(lastQuery().range.start.toISOString()).toBe("2026-09-30T17:00:00.000Z");
    expect(lastQuery().range.end.toISOString()).toBe("2026-10-31T16:59:59.999Z");
  });

  it("reports a truncated history and logs a warning", async () => {
    mocks.findSessionsInRange.mockResolvedValue({ rows: [sessionRow()], isTruncated: true });

    expect((await loadAdminDashboard(actor())).isTruncated).toBe(true);
    expect(mocks.warn).toHaveBeenCalledTimes(1);
  });

  it("builds typed rows with the student, teacher, and schedule data, and keeps the legacy aliases", async () => {
    const data = await loadAdminDashboard(actor());

    expect(data.history[0]).toMatchObject({
      _id: "ses-1",
      studentId: { _id: "s1", name: "Budi", participantId: "P1", studentIdNumber: "P1", studentClass: "10-1" },
      startTime: "2026-10-05T07:35:00.000Z", endTime: "2026-10-05T09:00:00.000Z",
      extraConsulMinutes: 10, extraMinutes: 10,
      companionTeacherId: { _id: "t1", name: "Sari", teacherCode: "S01" },
      scheduleId: { _id: "sch-1", teacherName: "Bu Sari", teacherCode: "S01" },
    });
    expect(data.students[0]).toMatchObject({ _id: "s1", studentIdNumber: "P1", createdAt: "2026-07-01T00:00:00.000Z" });
  });

  it("drops sessions whose student is not in the list", async () => {
    mocks.findSessionsInRange.mockResolvedValue({ rows: [sessionRow({ studentId: "ghost" })], isTruncated: false });

    expect((await loadAdminDashboard(actor())).history).toEqual([]);
  });
});