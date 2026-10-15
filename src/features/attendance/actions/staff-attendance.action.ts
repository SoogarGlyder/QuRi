"use server";

import { revalidatePath } from "next/cache";

import {
  ERROR_CODE,
  responseUtil,
  type ApiResponse,
} from "@/core/api/response.util";
import { createLogger } from "@/core/observability/logger";
import {
  STAFF_MESSAGE,
  STAFF_REJECTION_MESSAGE,
  type StaffRejectionReason,
} from "@/features/attendance/constants/attendance-message.const";
import { staffScanInputSchema } from "@/features/attendance/schemas/attendance.schema";
import {
  processStaffScan,
  type StaffScanOutcome,
} from "@/features/attendance/services/staff-attendance.service";
import { authorizeTeacher, type AuthContext } from "@/features/auth/services/guard.service";
import { USER_ROLE } from "@/features/users/constants/users.const";
import {
  buildValidationResponse,
  denyAttendanceAccess,
  runAttendanceTask,
} from "./attendance-action-support";

const logger = createLogger("staff-attendance.action");

type SuccessfulStaffOutcome = Exclude<StaffScanOutcome, { status: "rejected" }>;

export interface StaffScanResultData {
  readonly action: "clock_in" | "clock_out";
  /** Waktu server, format ISO. */
  readonly at: string;
  readonly workedMinutes: number | null;
}

const DUPLICATE_REASONS: ReadonlySet<StaffRejectionReason> = new Set([
  "ALREADY_CLOCKED_IN",
  "ALREADY_CLOCKED_OUT",
]);

/** Penolakan yang bisa berarti percobaan kecurangan dicatat sebagai warn. */
const SECURITY_RELEVANT_REASONS: ReadonlySet<StaffRejectionReason> = new Set([
  "QR_INVALID",
  "LOCATION_OUTSIDE",
  "LOCATION_NOT_CONFIGURED",
]);

function buildStaffScanResponse(
  staff: AuthContext,
  outcome: StaffScanOutcome,
): ApiResponse<StaffScanResultData | null> {
  if (outcome.status === "rejected") {
    const log = SECURITY_RELEVANT_REASONS.has(outcome.reason) ? logger.warn : logger.info;
    log("Staff attendance scan rejected.", { staffId: staff.userId, reason: outcome.reason });

    return responseUtil.error(
      STAFF_REJECTION_MESSAGE[outcome.reason](outcome.detail),
      null,
      DUPLICATE_REASONS.has(outcome.reason) ? ERROR_CODE.DUPLICATE : null,
    );
  }

  logger.info("Staff attendance recorded.", { staffId: staff.userId, status: outcome.status });
  revalidatePath(USER_ROLE.TEACHER.home);

  return outcome.status === "clocked_in"
    ? responseUtil.success(STAFF_MESSAGE.CLOCKED_IN, buildResultData(outcome))
    : responseUtil.success(STAFF_MESSAGE.CLOCKED_OUT, buildResultData(outcome));
}

function buildResultData(outcome: SuccessfulStaffOutcome): StaffScanResultData {
  return outcome.status === "clocked_in"
    ? { action: "clock_in", at: outcome.at.toISOString(), workedMinutes: null }
    : { action: "clock_out", at: outcome.at.toISOString(), workedMinutes: outcome.workedMinutes };
}

/** Scan QR kantor oleh guru atau admin: scan pertama hari itu = Clock-In, berikutnya = Clock-Out. */
export async function scanStaffAttendance(
  input: unknown,
): Promise<ApiResponse<StaffScanResultData | null>> {
  const staff = await authorizeTeacher();
  if (!staff) return denyAttendanceAccess();

  const parsedInput = staffScanInputSchema.safeParse(input);
  if (!parsedInput.success) return buildValidationResponse(parsedInput.error);

  return runAttendanceTask(
    "process a staff attendance scan",
    staff.userId,
    STAFF_MESSAGE.SCAN_FAILED,
    async (): Promise<ApiResponse<StaffScanResultData | null>> =>
      buildStaffScanResponse(staff, await processStaffScan(staff, parsedInput.data)),
  );
}