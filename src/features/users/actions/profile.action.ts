"use server";

import {
  ERROR_CODE,
  responseUtil,
  type ApiResponse,
} from "@/core/api/response.util";
import { createLogger } from "@/core/observability/logger";
import { SessionCreationError } from "@/features/auth/errors/auth.error";
import {
  authorizeUser,
  type AuthContext,
} from "@/features/auth/services/guard.service";
import {
  createSession,
  toSessionUser,
} from "@/features/auth/services/session.service";
import { PROFILE_MESSAGE } from "@/features/users/constants/profile-message.const";
import { changePasswordSchema } from "@/features/users/schemas/change-password.schema";
import { ownProfileUpdateSchema } from "@/features/users/schemas/profile.schema";
import {
  changeOwnPassword as runPasswordChange,
  updateOwnProfile as runProfileUpdate,
} from "@/features/users/services/profile.service";
import { SYSTEM_MESSAGE } from "@/shared/constants/ui.const";
import {
  buildUpdateResponse,
  buildValidationResponse,
  denyManagementAccess,
  runManagementTask,
  toManagementActor,
} from "./management-action-support";

const logger = createLogger("profile.action");

export interface PasswordChangeData {
  /** `true` bila sesi baru gagal dibuat; pengguna harus masuk lagi dengan password baru. */
  readonly requiresRelogin: boolean;
}

async function renewSessionAfterPasswordChange(
  context: AuthContext,
): Promise<ApiResponse<PasswordChangeData | null>> {
  try {
    await createSession(
      toSessionUser({
        id: context.userId,
        role: context.role,
        rank: context.rank,
        branchCode: context.branchCode,
      }),
    );
  } catch (error) {
    if (!(error instanceof SessionCreationError)) throw error;

    logger.info("Password changed; the session could not be renewed.", {
      userId: context.userId,
    });
    return responseUtil.success(PROFILE_MESSAGE.PASSWORD_CHANGED_RELOGIN, {
      requiresRelogin: true,
    });
  }

  logger.info("Password changed and the session was renewed.", { userId: context.userId });
  return responseUtil.success(PROFILE_MESSAGE.PASSWORD_CHANGED, { requiresRelogin: false });
}

/** Mengubah nama dan nomor HP milik pengguna yang sedang login. Tidak menerima id target. */
export async function updateOwnProfile(input: unknown): Promise<ApiResponse<null>> {
  const context = await authorizeUser();
  if (!context) return denyManagementAccess();

  return runManagementTask(
    "update own profile",
    context.userId,
    PROFILE_MESSAGE.UPDATE_FAILED,
    async (): Promise<ApiResponse<null>> => {
      const parsedInput = ownProfileUpdateSchema.safeParse(input);
      if (!parsedInput.success) return buildValidationResponse(parsedInput.error);

      const outcome = await runProfileUpdate(toManagementActor(context), parsedInput.data);

      return buildUpdateResponse(context, context.role, context.userId, outcome, {
        updatedMessage: SYSTEM_MESSAGE.SAVE_SUCCESS,
        notFoundMessage: PROFILE_MESSAGE.ACCOUNT_NOT_FOUND,
      });
    },
  );
}

export async function changeOwnPassword(
  input: unknown,
): Promise<ApiResponse<PasswordChangeData | null>> {
  const context = await authorizeUser();
  if (!context) return denyManagementAccess();

  return runManagementTask(
    "change own password",
    context.userId,
    PROFILE_MESSAGE.PASSWORD_CHANGE_FAILED,
    async (): Promise<ApiResponse<PasswordChangeData | null>> => {
      const parsedInput = changePasswordSchema.safeParse(input);
      if (!parsedInput.success) return buildValidationResponse(parsedInput.error);

      const outcome = await runPasswordChange(toManagementActor(context), parsedInput.data);

      switch (outcome.status) {
        case "rate_limited":
          return responseUtil.error(
            PROFILE_MESSAGE.PASSWORD_RATE_LIMITED,
            null,
            ERROR_CODE.RATE_LIMITED,
          );
        case "wrong_current_password":
          return responseUtil.error(
            PROFILE_MESSAGE.WRONG_CURRENT_PASSWORD,
            null,
            ERROR_CODE.VALIDATION_FAILED,
          );
        case "not_found":
          return responseUtil.error(PROFILE_MESSAGE.ACCOUNT_NOT_FOUND);
        case "changed":
          return renewSessionAfterPasswordChange(context);
      }
    },
  );
}