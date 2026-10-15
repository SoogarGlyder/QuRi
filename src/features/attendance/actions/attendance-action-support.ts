import "server-only";
import type { ZodError } from "zod";

import {
  ERROR_CODE,
  responseUtil,
  type ApiResponse,
  type ErrorResponse,
} from "@/core/api/response.util";
import { toFieldErrors } from "@/core/api/zod-error.util";
import { createLogger, serializeError } from "@/core/observability/logger";
import { ATTENDANCE_MESSAGE } from "@/features/attendance/constants/attendance-message.const";
import { getSession } from "@/features/auth/services/session.service";
import { SYSTEM_MESSAGE } from "@/shared/constants/ui.const";

const logger = createLogger("attendance.action");

export async function denyAttendanceAccess(): Promise<ErrorResponse> {
  const session = await getSession();

  return responseUtil.error(
    session ? SYSTEM_MESSAGE.ACCESS_DENIED : SYSTEM_MESSAGE.SESSION_EXPIRED,
    null,
    ERROR_CODE.FORBIDDEN,
  );
}

export function buildValidationResponse(error: ZodError): ErrorResponse {
  return responseUtil.validationError(ATTENDANCE_MESSAGE.INVALID_INPUT, toFieldErrors(error));
}

export async function runAttendanceTask<T>(
  taskName: string,
  actorId: string,
  failureMessage: string,
  task: () => Promise<ApiResponse<T>>,
): Promise<ApiResponse<T>> {
  try {
    return await task();
  } catch (error: unknown) {
    logger.error(`Failed to ${taskName}.`, { actorId, error: serializeError(error) });
    return responseUtil.error(failureMessage, error);
  }
}