// attendance/services/staff-attendance-admin.service.test.ts
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  injectManualStaffAttendance,
  listStaffAttendance,
  removeStaffAttendance,
} from "@/features/attendance/services/staff-attendance-admin.service";
import { BRANCH_ID } from "@/features/users/constants/branch.const";
import { TEACHER_RANK, USER_ROLE } from "@/features/users/constants/users.const";

const mocks = vi.hoisted(() => ({
  createManualStaffRecord: vi.fn(),
  deleteStaffRecordInBranches: vi.fn(),
  findStaffAttendanceOfBranches: vi.fn(),
  findTeacherReportProfile: vi.fn(),
  findPersonLabels: vi.fn(),
  warn: vi.fn(),
}));

vi.mock("@/core/observability/logger", () => ({ createLogger: () => ({ info: vi.fn(), warn: mocks.warn, error: vi.fn() }) }));
vi.mock("@/features/attendance/repositories/staff-attendance-admin.repository", () => ({
  createManualStaffRecord: mocks.createManualStaffRecord,
  deleteStaffRecordInBranches: mocks.deleteStaffRecordInBranches,
  findStaffAttendanceOfBranches: mocks.findStaffAttendanceOfBranches,
}));
vi.mock("@/features/users", () => ({
  findTeacherReportProfile: mocks.findTeacherReportProfile,
  findPersonLabels: mocks.findPersonLabels,
}));

const NOW = new Date("2026-10-05T03:00:00.000Z");
const ADMIN = { userId: "a1", role: USER_ROLE.ADMIN.id, rank: undefined, branchCode: BRANCH_ID.CPT } as const;
const HOMEROOM = { userId: "h1", role: USER_ROLE.TEACHER.id, rank: TEACHER_RANK.HOMEROOM, branchCode: BRANCH_ID.CPT } as const;
const INPUT = { teacherId: "t1", date: "2026-10-01", notes: "Server error" };
const TEACHER = { id: "t1", name: "Bu Sari", branchCode: BRANCH_ID.CPT };

describe("staff attendance admin service", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.findTeacherReportProfile.mockResolvedValue(TEACHER);
    mocks.createManualStaffRecord.mockResolvedValue({ status: "created", id: "r1" });
    mocks.findPersonLabels.mockResolvedValue(new Map());
  });

  describe("injectManualStaffAttendance", () => {
    it("denies actors who may not manage staff attendance, before touching anything", async () => {
      expect(await injectManualStaffAttendance(HOMEROOM, INPUT, NOW)).toEqual({ status: "denied" });
      expect(mocks.findTeacherReportProfile).not.toHaveBeenCalled();
    });

    it("rejects future dates and dates outside the academic year", async () => {
      expect((await injectManualStaffAttendance(ADMIN, { ...INPUT, date: "2026-10-09" }, NOW)).status).toBe("future_date");
      expect((await injectManualStaffAttendance(ADMIN, { ...INPUT, date: "2001-01-01" }, NOW)).status).toBe("out_of_period");
      expect(mocks.createManualStaffRecord).not.toHaveBeenCalled();
    });

    it("only looks for teachers inside the actor's branch", async () => {
      mocks.findTeacherReportProfile.mockResolvedValue(null);

      expect((await injectManualStaffAttendance(ADMIN, INPUT, NOW)).status).toBe("teacher_not_found");
      expect(mocks.findTeacherReportProfile).toHaveBeenCalledWith({ teacherId: "t1", branchFilter: { branchCode: BRANCH_ID.CPT } });
    });

    it("stores the default Jakarta shift with the audit trail, in the teacher's branch", async () => {
      expect(await injectManualStaffAttendance(ADMIN, INPUT, NOW)).toEqual({ status: "created", recordId: "r1", branchCode: BRANCH_ID.CPT });
      expect(mocks.createManualStaffRecord).toHaveBeenCalledWith({
        teacherId: "t1",
        teacherName: "Bu Sari",
        branchCode: BRANCH_ID.CPT,
        dateKey: "2026-10-01",
        clockIn: new Date("2026-10-01T05:00:00.000Z"), // 12:00 WIB
        clockOut: new Date("2026-10-01T13:00:00.000Z"), // 20:00 WIB
        notes: "Server error",
        inputtedById: "a1",
      });
    });

    it("reports a duplicate day", async () => {
      mocks.createManualStaffRecord.mockResolvedValue({ status: "duplicate" });

      expect((await injectManualStaffAttendance(ADMIN, INPUT, NOW)).status).toBe("duplicate");
    });
  });

  describe("listStaffAttendance", () => {
    it("returns nothing for actors who may not manage staff attendance", async () => {
      expect(await listStaffAttendance(HOMEROOM, { month: 10, year: 2026 })).toBeNull();
      expect(mocks.findStaffAttendanceOfBranches).not.toHaveBeenCalled();
    });

    it("reads the staff cutoff period, builds the rows, and warns when truncated", async () => {
      mocks.findStaffAttendanceOfBranches.mockResolvedValue({
        isTruncated: true,
        rows: [{ id: "r1", teacherId: "t1", teacherName: "Sari (lama)", clockIn: new Date("2026-10-01T05:00:00.000Z"), clockOut: null, isManualInput: true, manualNotes: "x" }],
      });
      mocks.findPersonLabels.mockResolvedValue(new Map([["t1", { name: "Bu Sari", teacherCode: "SARI01" }]]));

      const records = await listStaffAttendance(ADMIN, { month: 10, year: 2026 });

      expect(mocks.findStaffAttendanceOfBranches).toHaveBeenCalledWith(
        expect.objectContaining({
          branchCodes: [BRANCH_ID.CPT, BRANCH_ID.CENTER],
          range: { start: new Date("2026-09-28T17:00:00.000Z"), end: new Date("2026-10-28T16:59:59.999Z") },
        }),
      );
      expect(records).toEqual([
        { _id: "r1", teacherId: "t1", teacherName: "Bu Sari", teacherCode: "SARI01", clockIn: "2026-10-01T05:00:00.000Z", clockOut: null, isManualInput: true, manualNotes: "x" },
      ]);
      expect(mocks.warn).toHaveBeenCalledTimes(1);
    });
  });

  describe("removeStaffAttendance", () => {
    it("deletes inside the actor's branches only, and reports a missing record", async () => {
      mocks.deleteStaffRecordInBranches.mockResolvedValue(null);
      expect(await removeStaffAttendance(ADMIN, "r1")).toEqual({ status: "not_found" });
      expect(mocks.deleteStaffRecordInBranches).toHaveBeenCalledWith({ recordId: "r1", branchCodes: [BRANCH_ID.CPT, BRANCH_ID.CENTER] });

      expect(await removeStaffAttendance(HOMEROOM, "r1")).toEqual({ status: "denied" });
    });
  });
});