import "server-only";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import type { ZodError } from "zod";

import {
  ERROR_CODE,
  responseUtil,
  type ApiResponse,
  type ErrorResponse,
} from "@/core/api/response.util";
import { toFieldErrors } from "@/core/api/zod-error.util";
import { createLogger, serializeError } from "@/core/observability/logger";
import {
  buildBranchFilter,
  isSuperAdmin,
} from "@/features/auth/services/access-policy.service";
import type { AuthContext } from "@/features/auth/services/guard.service";
import { getSession } from "@/features/auth/services/session.service";
import { USER_MESSAGE } from "@/features/users/constants/user-message.const";
import { USER_MANAGEMENT_MESSAGE } from "@/features/users/constants/user-management-message.const";
import { USER_ROLE, type UserRole } from "@/features/users/constants/users.const";
import {
  syncUserName,
  type UserNameChange,
} from "@/features/users/services/user-name-sync.service";
import type {
  CreateOutcome,
  DeleteOutcome,
  ForbiddenReason,
  ManagementActor,
  UpdateOutcome,
} from "@/features/users/services/user-management.service";
import { SYSTEM_MESSAGE } from "@/shared/constants/ui.const";

const logger = createLogger("user-management.action");

export interface AccountCredential {
  readonly username: string;
  /** Terisi hanya bila password dibuat otomatis oleh server. */
  readonly temporaryPassword: string | null;
}

const FORBIDDEN_MESSAGE: Readonly<Record<ForbiddenReason, string>> = {
  SELF_DEACTIVATION: USER_MANAGEMENT_MESSAGE.SELF_DEACTIVATION,
  SELF_DELETION: USER_MANAGEMENT_MESSAGE.SELF_DELETION,
  ACADEMIC_STAFF_RANK_RESTRICTED: USER_MANAGEMENT_MESSAGE.ACADEMIC_STAFF_RANK_RESTRICTED,
};

export function toManagementActor(context: AuthContext): ManagementActor {
  return {
    userId: context.userId,
    role: context.role,
    branchCode: context.branchCode,
    isSuperAdmin: isSuperAdmin(context),
    branchFilter: buildBranchFilter(context),
  };
}

export async function denyManagementAccess(): Promise<ErrorResponse> {
  const session = await getSession();

  return responseUtil.error(
    session ? SYSTEM_MESSAGE.ACCESS_DENIED : SYSTEM_MESSAGE.SESSION_EXPIRED,
    null,
    ERROR_CODE.FORBIDDEN,
  );
}

export function buildValidationResponse(error: ZodError): ErrorResponse {
  return responseUtil.validationError(USER_MESSAGE.INVALID_INPUT, toFieldErrors(error));
}

export function buildInvalidIdResponse(): ErrorResponse {
  return responseUtil.error(
    USER_MANAGEMENT_MESSAGE.INVALID_ID,
    null,
    ERROR_CODE.VALIDATION_FAILED,
  );
}

export function refreshAdminPages(): void {
  // Coarse tapi benar; persempit dengan tag setelah pola pengambilan data halaman direview.
  revalidatePath(USER_ROLE.ADMIN.home, "layout");
}

/** `after()` dijalankan setelah respons dan dijamin selesai di Vercel (promise lepas tidak). */
export function scheduleNameSync(change: UserNameChange): void {
  after(async () => {
    try {
      await syncUserName(change);
    } catch (error) {
      logger.error("Name sync crashed.", {
        userId: change.userId,
        error: serializeError(error),
      });
    }
  });
}

export async function runManagementTask<T>(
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

function buildDuplicateResponse(duplicateField: string | null): ErrorResponse {
  const message =
    duplicateField === "username"
      ? USER_MANAGEMENT_MESSAGE.DUPLICATE_USERNAME
      : duplicateField === "teacherCode"
        ? USER_MANAGEMENT_MESSAGE.DUPLICATE_TEACHER_CODE
        : USER_MANAGEMENT_MESSAGE.DUPLICATE_ACCOUNT;

  return responseUtil.error(message, null, ERROR_CODE.DUPLICATE);
}

function buildForbiddenResponse(actorId: string, reason: ForbiddenReason): ErrorResponse {
  logger.warn("Management action was forbidden.", { actorId, reason });

  return responseUtil.error(FORBIDDEN_MESSAGE[reason], null, ERROR_CODE.FORBIDDEN);
}

export function buildCreateResponse(
  actor: AuthContext,
  role: UserRole,
  outcome: CreateOutcome,
  createdMessage: string,
): ApiResponse<AccountCredential | null> {
  switch (outcome.status) {
    case "duplicate":
      return buildDuplicateResponse(outcome.field);
    case "forbidden":
      return buildForbiddenResponse(actor.userId, outcome.reason);
    case "created": {
      logger.info("Account created.", {
        actorId: actor.userId,
        createdUserId: outcome.userId,
        role,
      });
      refreshAdminPages();

      const message =
        outcome.temporaryPassword === null
          ? createdMessage
          : `${createdMessage} Password awal: ${outcome.temporaryPassword}`;

      return responseUtil.success(message, {
        username: outcome.username,
        temporaryPassword: outcome.temporaryPassword,
      });
    }
  }
}

export function buildUpdateResponse(
  actor: AuthContext,
  role: UserRole,
  targetId: string,
  outcome: UpdateOutcome,
  copy: { readonly updatedMessage: string; readonly notFoundMessage: string },
): ApiResponse<null> {
  switch (outcome.status) {
    case "not_found":
      return responseUtil.error(copy.notFoundMessage);
    case "duplicate":
      return buildDuplicateResponse(outcome.field);
    case "forbidden":
      return buildForbiddenResponse(actor.userId, outcome.reason);
    case "updated":
      logger.info("Account updated.", {
        actorId: actor.userId,
        targetId,
        role,
        isRenamed: outcome.newName !== null,
        hasPasswordChange: outcome.hasPasswordChange,
      });
      if (outcome.newName !== null) {
        scheduleNameSync({ userId: targetId, newName: outcome.newName, role });
      }
      refreshAdminPages();

      return responseUtil.success(copy.updatedMessage);
  }
}

export function buildDeleteResponse(
  actor: AuthContext,
  role: UserRole,
  targetId: string,
  outcome: DeleteOutcome,
  copy: {
    readonly deletedMessage: string;
    readonly partiallyDeletedMessage?: string;
    readonly notFoundMessage: string;
  },
): ApiResponse<null> {
  switch (outcome.status) {
    case "not_found":
      return responseUtil.error(copy.notFoundMessage);
    case "forbidden":
      return buildForbiddenResponse(actor.userId, outcome.reason);
    case "deleted":
      logger.info("Account deleted.", {
        actorId: actor.userId,
        targetId,
        role,
        hasCleanupFailure: outcome.hasCleanupFailure,
      });
      refreshAdminPages();

      return responseUtil.success(
        outcome.hasCleanupFailure && copy.partiallyDeletedMessage !== undefined
          ? copy.partiallyDeletedMessage
          : copy.deletedMessage,
      );
  }
}