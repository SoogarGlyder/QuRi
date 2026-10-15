"use server";

import { revalidatePath } from "next/cache";

import {
  ERROR_CODE,
  responseUtil,
  type ApiResponse,
} from "@/core/api/response.util";
import { createLogger } from "@/core/observability/logger";
import { ATTENDANCE_MESSAGE } from "@/features/attendance/constants/attendance-message.const";
import {
  forceStopSchema,
  manualAttendanceSchema,
} from "@/features/attendance/schemas/attendance.schema";
import {
  forceStopSession as stopSession,
  recordManualAttendance as recordAttendance,
  type AttendanceAdmin,
} from "@/features/attendance/services/attendance-management.service";
import { buildBranchFilter } from "@/features/auth/services/access-policy.service";
import {
  authorizeAdminEditor,
  type AuthContext,
} from "@/features/auth/services/guard.service";
import { USER_ROLE } from "@/features/users/constants/users.const";
import {
  buildValidationResponse,
  denyAttendanceAccess,
  runAttendanceTask,
} from "./attendance-action-support";

const logger = createLogger("attendance-management.action");

function toAttendanceAdmin(context: AuthContext): AttendanceAdmin {
  return { userId: context.userId, branchFilter: buildBranchFilter(context) };
}

export async function recordManualAttendance(input: unknown): Promise<ApiResponse<null>> {
  const context = await authorizeAdminEditor();
  if (!context) return denyAttendanceAccess();

  const parsedInput = manualAttendanceSchema.safeParse(input);
  if (!parsedInput.success) return buildValidationResponse(parsedInput.error);

  return runAttendanceTask(
    "record manual attendance",
    context.userId,
    ATTENDANCE_MESSAGE.MANUAL_FAILED,
    async (): Promise<ApiResponse<null>> => {
      const outcome = await recordAttendance(toAttendanceAdmin(context), parsedInput.data);

      switch (outcome.status) {
        case "student_not_found":
          return responseUtil.error(ATTENDANCE_MESSAGE.STUDENT_NOT_FOUND, null, ERROR_CODE.FORBIDDEN);
        case "schedule_not_found":
          return responseUtil.error(ATTENDANCE_MESSAGE.SCHEDULE_NOT_FOUND);
        case "branch_mismatch":
          return responseUtil.error(ATTENDANCE_MESSAGE.SCHEDULE_BRANCH_MISMATCH, null, ERROR_CODE.FORBIDDEN);
        case "invalid_schedule_time":
          return responseUtil.error(ATTENDANCE_MESSAGE.SCHEDULE_INVALID_TIME);
        case "recorded":
          logger.info("Manual attendance recorded.", {
            actorId: context.userId,
            studentId: parsedInput.data.studentId,
            scheduleId: parsedInput.data.scheduleId,
            status: parsedInput.data.status,
            wasCreated: outcome.wasCreated,
          });
          revalidatePath(USER_ROLE.ADMIN.home, "layout");

          return responseUtil.success(ATTENDANCE_MESSAGE.MANUAL_RECORDED);
      }
    },
  );
}

export async function forceStopSession(
  sessionId: string,
  durationMinutes: number,
): Promise<ApiResponse<null>> {
  const context = await authorizeAdminEditor();
  if (!context) return denyAttendanceAccess();

  const parsedInput = forceStopSchema.safeParse({ sessionId, durationMinutes });
  if (!parsedInput.success) return buildValidationResponse(parsedInput.error);

  return runAttendanceTask(
    "force stop a session",
    context.userId,
    ATTENDANCE_MESSAGE.FORCE_STOP_FAILED,
    async (): Promise<ApiResponse<null>> => {
      const outcome = await stopSession(toAttendanceAdmin(context), parsedInput.data);

      switch (outcome.status) {
        case "not_found":
          return responseUtil.error(ATTENDANCE_MESSAGE.SESSION_NOT_FOUND);
        case "not_running":
          return responseUtil.error(ATTENDANCE_MESSAGE.SESSION_NOT_RUNNING);
        case "duration_exceeds_elapsed":
          return responseUtil.error(ATTENDANCE_MESSAGE.DURATION_EXCEEDS_ELAPSED);
        case "stopped":
          logger.info("Session was force stopped.", {
            actorId: context.userId,
            sessionId: parsedInput.data.sessionId,
            durationMinutes: parsedInput.data.durationMinutes,
            isPenalty: outcome.isPenalty,
          });
          revalidatePath(USER_ROLE.ADMIN.home, "layout");

          return responseUtil.success(ATTENDANCE_MESSAGE.FORCE_STOPPED(parsedInput.data.durationMinutes));
      }
    },
  );
}