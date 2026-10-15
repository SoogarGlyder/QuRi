import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  ATTENDANCE_CONFIG,
  BARCODE_PREFIX,
  STAFF_NAME_FALLBACK,
} from "@/features/attendance/constants/attendance.const";
import type { StaffScanInput } from "@/features/attendance/schemas/attendance.schema";
import { processStaffScan } from "@/features/attendance/services/staff-attendance.service";
import type { AuthContext } from "@/features/auth/services/guard.service";
import { BRANCH_ID } from "@/features/users/constants/branch.const";
import { USER_ROLE } from "@/features/users/constants/users.const";

const mocks = vi.hoisted(() => ({
  findStaffRecordOfDay: vi.fn(),
  createStaffRecord: vi.fn(),
  closeStaffRecord: vi.fn(),
  countOpenRecordsBefore: vi.fn(),
  verifyAttendanceLocation: vi.fn(),
  findUserNameById: vi.fn(),
}));

vi.mock("@/core/observability/logger", () => ({
  createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
  serializeError: (error: unknown) => ({ message: String(error) }),
}));
vi.mock("@/features/attendance/repositories/staff-attendance.repository", () => ({
  findStaffRecordOfDay: mocks.findStaffRecordOfDay,
  createStaffRecord: mocks.createStaffRecord,
  closeStaffRecord: mocks.closeStaffRecord,
  countOpenRecordsBefore: mocks.countOpenRecordsBefore,
}));
vi.mock("@/features/attendance/services/location-verification.service", () => ({
  verifyAttendanceLocation: mocks.verifyAttendanceLocation,
}));
vi.mock("@/features/users", () => ({ findUserNameById: mocks.findUserNameById }));

const BRANCH = BRANCH_ID.CPT;
const NOW = new Date("2026-10-05T01:00:00.000Z"); // 08:00 WIB
const START_OF_TODAY = new Date("2026-10-04T17:00:00.000Z"); // 00:00 WIB

const STAFF: AuthContext = {
  userId: "507f1f77bcf86cd799439011",
  role: USER_ROLE.TEACHER.id,
  rank: undefined,
  branchCode: BRANCH,
  assignedClasses: [],
};

function buildInput(overrides: Partial<StaffScanInput> = {}): StaffScanInput {
  return { qrText: BARCODE_PREFIX.ADMIN, location: undefined, ...overrides };
}

function openRecord(clockIn: Date = NOW) {
  return { id: "rec-1", clockIn, clockOut: null };
}

function minutesAfter(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60_000);
}

describe("processStaffScan", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.verifyAttendanceLocation.mockReturnValue({ ok: true });
    mocks.findStaffRecordOfDay.mockResolvedValue(null);
    mocks.findUserNameById.mockResolvedValue("Bu Sari");
    mocks.createStaffRecord.mockResolvedValue({ status: "created", id: "rec-1" });
    mocks.closeStaffRecord.mockResolvedValue(true);
    mocks.countOpenRecordsBefore.mockResolvedValue(0);
  });

  describe("entry checks", () => {
    it("rejects any other qr text before touching location or the database", async () => {
      const outcome = await processStaffScan(STAFF, buildInput({ qrText: "QR-KONSUL" }), NOW);

      expect(outcome).toMatchObject({ status: "rejected", reason: "QR_INVALID" });
      expect(mocks.verifyAttendanceLocation).not.toHaveBeenCalled();
      expect(mocks.findStaffRecordOfDay).not.toHaveBeenCalled();
    });

    it("stops at a failed location check without reading or writing any record", async () => {
      mocks.verifyAttendanceLocation.mockReturnValue({
        ok: false,
        reason: "LOCATION_OUTSIDE",
        detail: "230",
      });
      const location = { lat: -6.2, lng: 106.8, accuracyMeters: 20, capturedAtMs: NOW.getTime() };

      const outcome = await processStaffScan(STAFF, buildInput({ location }), NOW);

      expect(outcome).toEqual({ status: "rejected", reason: "LOCATION_OUTSIDE", detail: "230" });
      expect(mocks.verifyAttendanceLocation).toHaveBeenCalledWith({
        branchCode: BRANCH,
        location,
        now: NOW,
      });
      expect(mocks.findStaffRecordOfDay).not.toHaveBeenCalled();
      expect(mocks.createStaffRecord).not.toHaveBeenCalled();
    });
  });

  describe("clock in", () => {
    it("records the staff member's own branch, name, and the Jakarta work date", async () => {
      const outcome = await processStaffScan(STAFF, buildInput(), NOW);

      expect(outcome).toEqual({ status: "clocked_in", at: NOW });
      expect(mocks.createStaffRecord).toHaveBeenCalledWith({
        branchCode: BRANCH,
        teacherId: STAFF.userId,
        teacherName: "Bu Sari",
        clockIn: NOW,
        workDate: "2026-10-05",
        location: null,
      });
    });

    it("keeps the location reading, including accuracy and capture time, as an audit trail", async () => {
      const location = {
        lat: -6.2,
        lng: 106.8,
        accuracyMeters: 20,
        capturedAtMs: NOW.getTime() - 5_000,
      };

      await processStaffScan(STAFF, buildInput({ location }), NOW);

      expect(mocks.createStaffRecord).toHaveBeenCalledWith(
        expect.objectContaining({
          location: { lat: -6.2, lng: 106.8, accuracyMeters: 20, capturedAt: new Date(NOW.getTime() - 5_000) },
        }),
      );
    });

    it("uses the Jakarta day, not the server day, for the work date and the lookup", async () => {
      const justPastJakartaMidnight = new Date("2026-10-05T17:30:00.000Z"); // 00:30 WIB tanggal 6

      await processStaffScan(STAFF, buildInput(), justPastJakartaMidnight);

      expect(mocks.findStaffRecordOfDay).toHaveBeenCalledWith(
        expect.objectContaining({ teacherId: STAFF.userId, workDate: "2026-10-06" }),
      );
      expect(mocks.createStaffRecord).toHaveBeenCalledWith(
        expect.objectContaining({ workDate: "2026-10-06" }),
      );
    });

    it("falls back to a default name when the profile cannot be read", async () => {
      mocks.findUserNameById.mockResolvedValue(null);

      await processStaffScan(STAFF, buildInput(), NOW);

      expect(mocks.createStaffRecord).toHaveBeenCalledWith(
        expect.objectContaining({ teacherName: STAFF_NAME_FALLBACK }),
      );
    });

    it("treats a duplicate insert (double tap, two devices) as already clocked in", async () => {
      mocks.createStaffRecord.mockResolvedValue({ status: "duplicate" });

      expect(await processStaffScan(STAFF, buildInput(), NOW)).toMatchObject({
        status: "rejected",
        reason: "ALREADY_CLOCKED_IN",
      });
      expect(mocks.countOpenRecordsBefore).not.toHaveBeenCalled();
    });

    it("looks for forgotten clock-outs of earlier days, but never fails the scan over it", async () => {
      mocks.countOpenRecordsBefore.mockRejectedValue(new Error("db down"));

      const outcome = await processStaffScan(STAFF, buildInput(), NOW);

      expect(outcome).toEqual({ status: "clocked_in", at: NOW });
      expect(mocks.countOpenRecordsBefore).toHaveBeenCalledWith(STAFF.userId, START_OF_TODAY);
    });
  });

  describe("clock out", () => {
    beforeEach(() => {
      mocks.findStaffRecordOfDay.mockResolvedValue(openRecord());
    });

    it("closes the open record for the same staff member and reports the worked minutes", async () => {
      const clockOutAt = minutesAfter(NOW, 8 * 60);

      const outcome = await processStaffScan(STAFF, buildInput(), clockOutAt);

      expect(outcome).toEqual({ status: "clocked_out", at: clockOutAt, workedMinutes: 480 });
      expect(mocks.closeStaffRecord).toHaveBeenCalledWith({
        recordId: "rec-1",
        teacherId: STAFF.userId,
        clockOut: clockOutAt,
        location: null,
      });
      expect(mocks.createStaffRecord).not.toHaveBeenCalled();
    });

    it("refuses a clock-out before the minimum shift and writes nothing", async () => {
      const outcome = await processStaffScan(
        STAFF,
        buildInput(),
        minutesAfter(NOW, ATTENDANCE_CONFIG.MIN_STAFF_SHIFT_MINUTES - 1),
      );

      expect(outcome).toEqual({
        status: "rejected",
        reason: "CLOCK_OUT_TOO_SOON",
        detail: String(ATTENDANCE_CONFIG.MIN_STAFF_SHIFT_MINUTES),
      });
      expect(mocks.closeStaffRecord).not.toHaveBeenCalled();
    });

    it("rejects a third scan after the day was already clocked out", async () => {
      mocks.findStaffRecordOfDay.mockResolvedValue({
        id: "rec-1",
        clockIn: NOW,
        clockOut: minutesAfter(NOW, 480),
      });

      expect(await processStaffScan(STAFF, buildInput(), minutesAfter(NOW, 500))).toMatchObject({
        status: "rejected",
        reason: "ALREADY_CLOCKED_OUT",
      });
      expect(mocks.closeStaffRecord).not.toHaveBeenCalled();
    });

    it("rejects when another request closed the record first", async () => {
      mocks.closeStaffRecord.mockResolvedValue(false);

      expect(await processStaffScan(STAFF, buildInput(), minutesAfter(NOW, 480))).toMatchObject({
        status: "rejected",
        reason: "ALREADY_CLOCKED_OUT",
      });
    });
  });
});