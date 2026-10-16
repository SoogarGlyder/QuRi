"use server";

import {
  ERROR_CODE,
  responseUtil,
  type ApiResponse,
} from "@/core/api/response.util";
import { getClientIp } from "@/core/lib/client-ip";
import { createLogger, serializeError } from "@/core/observability/logger";
import { AUTH_MESSAGE } from "@/features/auth/constants/auth-message.const";
import { SessionCreationError } from "@/features/auth/errors/auth.error";
import { loginInputSchema } from "@/features/auth/schemas/login.schema";
import { authorizeUser, type AuthContext } from "@/features/auth/services/guard.service";
import { authenticateUser } from "@/features/auth/services/login.service";
import { createSession, destroySession } from "@/features/auth/services/session.service";

const logger = createLogger("auth.action");

export interface LoginSuccessData {
  readonly redirectTo: string;
}

export async function loginUser(
  input: unknown,
): Promise<ApiResponse<LoginSuccessData | null>> {
  const parsedInput = loginInputSchema.safeParse(input);
  if (!parsedInput.success) {
    return responseUtil.error(AUTH_MESSAGE.INPUT_REQUIRED, null, ERROR_CODE.VALIDATION_FAILED);
  }

  try {
    const outcome = await authenticateUser({
      ...parsedInput.data,
      clientIp: await getClientIp(),
    });

    switch (outcome.status) {
      case "success":
        await createSession(outcome.sessionUser);
        return responseUtil.success(AUTH_MESSAGE.LOGIN_SUCCESS, {
          redirectTo: outcome.redirectTo,
        });
      case "rate_limited":
        return responseUtil.error(AUTH_MESSAGE.TOO_MANY_ATTEMPTS, null, ERROR_CODE.RATE_LIMITED);
      case "inactive":
        return responseUtil.error(AUTH_MESSAGE.ACCOUNT_INACTIVE, null, ERROR_CODE.FORBIDDEN);
      case "ambiguous":
        return responseUtil.error(AUTH_MESSAGE.AMBIGUOUS_IDENTIFIER);
      case "invalid_credentials":
        return responseUtil.error(AUTH_MESSAGE.INVALID_CREDENTIALS);
    }
  } catch (error: unknown) {
    if (error instanceof SessionCreationError) {
      return responseUtil.error(AUTH_MESSAGE.SESSION_FAILED, error);
    }

    logger.error("Login flow failed unexpectedly.", { error: serializeError(error) });
    return responseUtil.error(AUTH_MESSAGE.LOGIN_ERROR, error);
  }
}

export async function logoutUser(): Promise<ApiResponse<null>> {
  try {
    await destroySession();
    return responseUtil.success(AUTH_MESSAGE.LOGOUT_SUCCESS);
  } catch (error: unknown) {
    logger.error("Failed to destroy the session.", { error: serializeError(error) });
    return responseUtil.error(AUTH_MESSAGE.LOGOUT_FAILED, error);
  }
}

/** Data pengguna terkini dari DB (bukan sekadar klaim token). */
export async function getCurrentUser(): Promise<AuthContext | null> {
  return authorizeUser();
}