import "server-only";
import { revalidatePath } from "next/cache";
import type { ZodError } from "zod";

import {
  ERROR_CODE,
  responseUtil,
  type ApiResponse,
  type ErrorResponse,
} from "@/core/api/response.util";
import { toFieldErrors } from "@/core/api/zod-error.util";
import { createLogger, serializeError } from "@/core/observability/logger";
import { getSession } from "@/features/auth/services/session.service";
import { SCHEDULE_MESSAGE } from "@/features/schedule/constants/schedule-message.const";
import { USER_ROLE } from "@/features/users/constants/users.const";
import { SYSTEM_MESSAGE } from "@/shared/constants/ui.const";

const logger = createLogger("schedule.action");

export async function denyScheduleAccess(): Promise<ErrorResponse> {
  const session = await getSession();

  return responseUtil.error(
    session ? SYSTEM_MESSAGE.ACCESS_DENIED : SYSTEM_MESSAGE.SESSION_EXPIRED,
    null,
    ERROR_CODE.FORBIDDEN,
  );
}

export function buildValidationResponse(error: ZodError): ErrorResponse {
  return responseUtil.validationError(SCHEDULE_MESSAGE.INVALID_INPUT, toFieldErrors(error));
}

export function buildInvalidIdResponse(): ErrorResponse {
  return responseUtil.error(SCHEDULE_MESSAGE.INVALID_ID, null, ERROR_CODE.VALIDATION_FAILED);
}

/** Admin melihat jadwal di area admin; guru melihat jurnalnya di halaman utamanya. */
export function refreshScheduleViews(): void {
  revalidatePath(USER_ROLE.ADMIN.home, "layout");
  revalidatePath(USER_ROLE.TEACHER.home);
}

export async function runScheduleTask<T>(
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