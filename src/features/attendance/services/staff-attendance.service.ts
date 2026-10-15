import "server-only";

import { createLogger, serializeError } from "@/core/observability/logger";
import type { StaffRejectionReason } from "@/features/attendance/constants/attendance-message.const";
import {
  ATTENDANCE_CONFIG,
  BARCODE_PREFIX,
  STAFF_NAME_FALLBACK,
} from "@/features/attendance/constants/attendance.const";
import {
  closeStaffRecord,
  countOpenRecordsBefore,
  createStaffRecord,
  findStaffRecordOfDay,
  type StaffLocationRecord,
} from "@/features/attendance/repositories/staff-attendance.repository";
import type {
  LocationReadingInput,
  StaffScanInput,
} from "@/features/attendance/schemas/attendance.schema";
import { verifyAttendanceLocation } from "@/features/attendance/services/location-verification.service";
import { decideStaffAction } from "@/features/attendance/services/staff-attendance-policy.service";
import type { AuthContext } from "@/features/auth/services/guard.service";
import { findUserNameById } from "@/features/users";
import { timeUtil, type DateRange } from "@/shared/utils/time.util";

const logger = createLogger("staff-attendance.service");

export type StaffScanOutcome =
  | { readonly status: "clocked_in"; readonly at: Date }
  | { readonly status: "clocked_out"; readonly at: Date; readonly workedMinutes: number }
  | {
      readonly status: "rejected";
      readonly reason: StaffRejectionReason;
      readonly detail: string;
    };

interface ScanMoment {
  readonly now: Date;
  readonly workDate: string;
  readonly dayRange: DateRange;
}

function reject(reason: StaffRejectionReason, detail: string = ""): StaffScanOutcome {
  return { status: "rejected", reason, detail };
}

function toStaffLocation(location: LocationReadingInput | undefined): StaffLocationRecord | null {
  return location === undefined
    ? null
    : {
        lat: location.lat,
        lng: location.lng,
        accuracyMeters: location.accuracyMeters,
        capturedAt: new Date(location.capturedAtMs),
      };
}

/** Hanya untuk jejak audit: kegagalan menghitung tidak boleh menggagalkan absensi yang sudah tersimpan. */
async function warnAboutOpenRecords(teacherId: string, dayStart: Date): Promise<void> {
  try {
    const openRecordCount = await countOpenRecordsBefore(teacherId, dayStart);

    if (openRecordCount > 0) {
      logger.warn("Staff member has earlier attendance records that were never clocked out.", {
        teacherId,
        openRecordCount,
      });
    }
  } catch (error) {
    logger.error("Failed to count open staff attendance records.", {
      teacherId,
      error: serializeError(error),
    });
  }
}

async function clockIn(
  staff: AuthContext,
  input: StaffScanInput,
  moment: ScanMoment,
): Promise<StaffScanOutcome> {
  const teacherName = (await findUserNameById(staff.userId)) ?? STAFF_NAME_FALLBACK;

  const creation = await createStaffRecord({
    branchCode: staff.branchCode,
    teacherId: staff.userId,
    teacherName,
    clockIn: moment.now,
    workDate: moment.workDate,
    location: toStaffLocation(input.location),
  });
  // Indeks unik {teacherId, workDate}: dua scan bersamaan hanya menghasilkan satu rekaman.
  if (creation.status === "duplicate") return reject("ALREADY_CLOCKED_IN");

  await warnAboutOpenRecords(staff.userId, moment.dayRange.start);

  return { status: "clocked_in", at: moment.now };
}

async function clockOut(
  staff: AuthContext,
  input: StaffScanInput,
  moment: ScanMoment,
  target: { readonly recordId: string; readonly workedMinutes: number },
): Promise<StaffScanOutcome> {
  const wasClosed = await closeStaffRecord({
    recordId: target.recordId,
    teacherId: staff.userId,
    clockOut: moment.now,
    location: toStaffLocation(input.location),
  });

  return wasClosed
    ? { status: "clocked_out", at: moment.now, workedMinutes: target.workedMinutes }
    : reject("ALREADY_CLOCKED_OUT");
}

/**
 * Urutan: QR → lokasi → rekaman hari ini → keputusan. QR staf statis dan diketahui banyak orang,
 * jadi cek lokasi per cabang adalah satu-satunya kontrol yang berarti (aktif bila cabang `REQUIRED`).
 */
export async function processStaffScan(
  staff: AuthContext,
  input: StaffScanInput,
  now: Date = new Date(),
): Promise<StaffScanOutcome> {
  if (input.qrText !== BARCODE_PREFIX.ADMIN) return reject("QR_INVALID");

  const locationCheck = verifyAttendanceLocation({
    branchCode: staff.branchCode,
    location: input.location,
    now,
  });
  if (!locationCheck.ok) return reject(locationCheck.reason, locationCheck.detail);

  const moment: ScanMoment = {
    now,
    workDate: timeUtil.getJakartaDateString(now),
    dayRange: timeUtil.getDayRange(now),
  };
  const record = await findStaffRecordOfDay({
    teacherId: staff.userId,
    workDate: moment.workDate,
    dayRange: moment.dayRange,
  });
  const action = decideStaffAction(record, now);

  switch (action.kind) {
    case "already_clocked_out":
      return reject("ALREADY_CLOCKED_OUT");
    case "too_soon":
      return reject("CLOCK_OUT_TOO_SOON", String(ATTENDANCE_CONFIG.MIN_STAFF_SHIFT_MINUTES));
    case "clock_in":
      return clockIn(staff, input, moment);
    case "clock_out":
      return clockOut(staff, input, moment, action);
  }
}