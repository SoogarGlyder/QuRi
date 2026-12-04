// auth/services/action-support.service.ts (ganti isi)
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

export interface ActionSupport {
  readonly denyAccess: () => Promise<ErrorResponse>;
  readonly runAction: <T>(
    taskName: string,
    actorId: string,
    failureMessage: string,
    task: () => Promise<ApiResponse<T>>,
  ) => Promise<ApiResponse<T>>;
}

/** Satu implementasi untuk semua fitur; `scope` hanya menandai asal log. */
export function createActionSupport(scope: string): ActionSupport {
  const logger = createLogger(`${scope}.action`);

  return {
    denyAccess: async () => {
      const session = await getSession();

      return responseUtil.error(
        session ? SYSTEM_MESSAGE.ACCESS_DENIED : SYSTEM_MESSAGE.SESSION_EXPIRED,
        null,
        ERROR_CODE.FORBIDDEN,
      );
    },
    runAction: async (taskName, actorId, failureMessage, task) => {
      try {
        return await task();
      } catch (error: unknown) {
        logger.error(`Failed to ${taskName}.`, { actorId, error: serializeError(error) });
        return responseUtil.error(failureMessage, error);
      }
    },
  };
}

const defaultSupport = createActionSupport("action");

export const denyAccess = defaultSupport.denyAccess;
export const runAction = defaultSupport.runAction;