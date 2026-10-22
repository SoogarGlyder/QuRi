"use server";

import { revalidatePath } from "next/cache";

import { ERROR_CODE, responseUtil, type ApiResponse } from "@/core/api/response.util";
import { toFieldErrors } from "@/core/api/zod-error.util";
import { createLogger } from "@/core/observability/logger";
import { STAFF_ATTENDANCE_ADMIN_MESSAGE as MESSAGE } from "@/features/attendance/constants/staff-attendance-admin.const";
import {
  staffAttendancePeriodSchema,
  staffManualAttendanceSchema,
  staffRecordIdSchema,
} from "@/features/attendance/schemas/staff-attendance-admin.schema";
import {
  injectManualStaffAttendance,
  listStaffAttendance,
  removeStaffAttendance,
  type StaffAttendanceDTO,
} from "@/features/attendance/services/staff-attendance-admin.service";
import { denyAccess, runAction } from "@/features/auth/services/action-support.service";
import { authorizeAdminEditor } from "@/features/auth/services/guard.service";
import { USER_ROLE } from "@/features/users/constants/users.const";

const logger = createLogger("staff-attendance-admin.action");

export type { StaffAttendanceDTO };

/** `date` berformat YYYY-MM-DD (zona Jakarta). `payload` divalidasi di server. */
export async function inputStaffManualAttendance(payload: unknown): Promise<ApiResponse<null>> {
  const actor = await authorizeAdminEditor();
  if (!actor) return denyAccess();

  const parsed = staffManualAttendanceSchema.safeParse(payload);
  if (!parsed.success) return responseUtil.validationError(MESSAGE.INVALID_INPUT, toFieldErrors(parsed.error));

  return runAction("inject a staff attendance", actor.userId, MESSAGE.INJECT_FAILED, async (): Promise<ApiResponse<null>> => {
    const outcome = await injectManualStaffAttendance(actor, parsed.data);

    switch (outcome.status) {
      case "denied":
        return denyAccess();
      case "teacher_not_found":
        return responseUtil.error(MESSAGE.TEACHER_NOT_FOUND, null, ERROR_CODE.FORBIDDEN);
      case "future_date":
        return responseUtil.error(MESSAGE.FUTURE_DATE, null, ERROR_CODE.VALIDATION_FAILED);
      case "out_of_period":
        return responseUtil.error(MESSAGE.OUT_OF_PERIOD, null, ERROR_CODE.VALIDATION_FAILED);
      case "duplicate":
        return responseUtil.error(MESSAGE.DUPLICATE, null, ERROR_CODE.DUPLICATE);
      case "invalid_time_config":
        return responseUtil.error(MESSAGE.INVALID_TIME_CONFIG);
      case "created":
        logger.info("Staff attendance injected manually.", {
          actorId: actor.userId,
          teacherId: parsed.data.teacherId,
          date: parsed.data.date,
          recordId: outcome.recordId,
          branchCode: outcome.branchCode,
          hasNotes: parsed.data.notes !== null,
        });
        revalidatePath(USER_ROLE.ADMIN.home, "layout");
        return responseUtil.success(MESSAGE.INJECTED);
    }
  });
}

export async function fetchStaffAttendanceRecords(
  month: number,
  year: number,
): Promise<ApiResponse<StaffAttendanceDTO[] | null>> {
  const actor = await authorizeAdminEditor();
  if (!actor) return denyAccess();

  const period = staffAttendancePeriodSchema.safeParse({ month, year });
  if (!period.success) return responseUtil.error(MESSAGE.INVALID_PERIOD, null, ERROR_CODE.VALIDATION_FAILED);

  return runAction("list staff attendance", actor.userId, MESSAGE.LOAD_FAILED, async (): Promise<ApiResponse<StaffAttendanceDTO[] | null>> => {
    const records = await listStaffAttendance(actor, period.data);

    return records === null ? denyAccess() : responseUtil.success(MESSAGE.LOADED, [...records]);
  });
}

export async function deleteStaffAttendanceRecord(id: string): Promise<ApiResponse<null>> {
  const actor = await authorizeAdminEditor();
  if (!actor) return denyAccess();

  const parsedId = staffRecordIdSchema.safeParse(id);
  if (!parsedId.success) return responseUtil.error(MESSAGE.INVALID_ID, null, ERROR_CODE.VALIDATION_FAILED);

  return runAction("delete a staff attendance", actor.userId, MESSAGE.DELETE_FAILED, async (): Promise<ApiResponse<null>> => {
    const outcome = await removeStaffAttendance(actor, parsedId.data);

    if (outcome.status === "denied") return denyAccess();
    if (outcome.status === "not_found") return responseUtil.error(MESSAGE.NOT_FOUND);

    logger.info("Staff attendance deleted.", {
      actorId: actor.userId,
      recordId: parsedId.data,
      teacherId: outcome.deleted.teacherId,
      clockIn: outcome.deleted.clockIn.toISOString(),
      wasManual: outcome.deleted.isManualInput,
    });
    revalidatePath(USER_ROLE.ADMIN.home, "layout");

    return responseUtil.success(MESSAGE.DELETED);
  });
}