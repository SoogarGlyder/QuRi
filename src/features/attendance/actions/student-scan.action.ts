"use server";

import { revalidatePath } from "next/cache";

import {
  ERROR_CODE,
  responseUtil,
  type ApiResponse,
} from "@/core/api/response.util";
import { createLogger } from "@/core/observability/logger";
import {
  ATTENDANCE_MESSAGE,
  SCAN_REJECTION_MESSAGE,
  type ScanRejectionReason,
} from "@/features/attendance/constants/attendance-message.const";
import { scanInputSchema } from "@/features/attendance/schemas/attendance.schema";
import {
  processAttendanceScan,
  type ScanOutcome,
} from "@/features/attendance/services/student-scan.service";
import { authorizeStudent, type AuthContext } from "@/features/auth/services/guard.service";
import { findActiveTeachersInBranch } from "@/features/users";
import { USER_ROLE } from "@/features/users/constants/users.const";
import {
  buildValidationResponse,
  denyAttendanceAccess,
  runAttendanceTask,
} from "./attendance-action-support";

const logger = createLogger("student-scan.action");

type SuccessfulScanOutcome = Exclude<ScanOutcome, { status: "rejected" }>;

export interface ScanResultData {
  readonly status: SuccessfulScanOutcome["status"];
  readonly earnedExp: number;
}

export interface TeacherDropdownItem {
  readonly _id: string;
  readonly name: string;
}

const DUPLICATE_REASONS: ReadonlySet<ScanRejectionReason> = new Set([
  "ALREADY_COMPLETED",
  "ALREADY_CHECKED_IN",
  "CONSULTATION_ONGOING",
]);

/** Penolakan yang bisa berarti percobaan kecurangan dicatat sebagai warn. */
const SECURITY_RELEVANT_REASONS: ReadonlySet<ScanRejectionReason> = new Set([
  "QR_INVALID",
  "BRANCH_MISMATCH",
  "LOCATION_OUTSIDE",
  "LOCATION_NOT_CONFIGURED",
]);

function buildSuccessMessage(outcome: SuccessfulScanOutcome): string {
  switch (outcome.status) {
    case "class_checked_in":
      return ATTENDANCE_MESSAGE.CLASS_CHECKED_IN(outcome.lateMinutes);
    case "class_checked_out":
      return ATTENDANCE_MESSAGE.CLASS_CHECKED_OUT(outcome.earnedExp);
    case "consultation_started":
      return ATTENDANCE_MESSAGE.CONSULTATION_STARTED(outcome.subjectName);
    case "consultation_finished":
      return ATTENDANCE_MESSAGE.CONSULTATION_FINISHED(outcome.earnedExp, outcome.wasExpCapped);
    case "consultation_cancelled":
      return ATTENDANCE_MESSAGE.CONSULTATION_CANCELLED(outcome.minimumMinutes);
  }
}

function buildScanResponse(
  student: AuthContext,
  outcome: ScanOutcome,
): ApiResponse<ScanResultData | null> {
  if (outcome.status === "rejected") {
    const log = SECURITY_RELEVANT_REASONS.has(outcome.reason) ? logger.warn : logger.info;
    log("Attendance scan rejected.", { studentId: student.userId, reason: outcome.reason });

    return responseUtil.error(
      SCAN_REJECTION_MESSAGE[outcome.reason](outcome.detail),
      null,
      DUPLICATE_REASONS.has(outcome.reason) ? ERROR_CODE.DUPLICATE : null,
    );
  }

  logger.info("Attendance scan processed.", { studentId: student.userId, status: outcome.status });
  revalidatePath(USER_ROLE.STUDENT.home);

  return responseUtil.success(buildSuccessMessage(outcome), {
    status: outcome.status,
    earnedExp: "earnedExp" in outcome ? outcome.earnedExp : 0,
  });
}

export async function getAvailableTeachersDropdown(): Promise<ApiResponse<TeacherDropdownItem[] | null>> {
  const student = await authorizeStudent();
  if (!student) return denyAttendanceAccess();

  return runAttendanceTask(
    "load companion teachers",
    student.userId,
    ATTENDANCE_MESSAGE.TEACHERS_LOAD_FAILED,
    async (): Promise<ApiResponse<TeacherDropdownItem[] | null>> => {
      const teachers = await findActiveTeachersInBranch(student.branchCode);

      return responseUtil.success(
        ATTENDANCE_MESSAGE.TEACHERS_LOADED,
        teachers.map(({ id, name }) => ({ _id: id, name })),
      );
    },
  );
}

/** Check-in/check-out kelas dan konsultasi. Satu pintu: scan yang sama bergantian masuk dan keluar. */
export async function scanAttendance(
  input: unknown,
): Promise<ApiResponse<ScanResultData | null>> {
  const student = await authorizeStudent();
  if (!student) return denyAttendanceAccess();

  const parsedInput = scanInputSchema.safeParse(input);
  if (!parsedInput.success) return buildValidationResponse(parsedInput.error);

  return runAttendanceTask(
    "process an attendance scan",
    student.userId,
    ATTENDANCE_MESSAGE.SCAN_FAILED,
    async (): Promise<ApiResponse<ScanResultData | null>> =>
      buildScanResponse(student, await processAttendanceScan(student, parsedInput.data)),
  );
}