import "server-only";

import {
  ERROR_CODE,
  responseUtil,
  type ApiResponse,
  type ErrorResponse,
} from "@/core/api/response.util";
import { createLogger, serializeError } from "@/core/observability/logger";
import { getSession } from "@/features/auth/services/session.service";
import { SYSTEM_MESSAGE } from "@/shared/constants/ui.const";

const logger = createLogger("gamification.action");

export async function denyGamificationAccess(): Promise<ErrorResponse> {
  const session = await getSession();

  return responseUtil.error(
    session ? SYSTEM_MESSAGE.ACCESS_DENIED : SYSTEM_MESSAGE.SESSION_EXPIRED,
    null,
    ERROR_CODE.FORBIDDEN,
  );
}

export async function runGamificationTask<T>(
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