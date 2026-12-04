import "server-only";
import { revalidatePath } from "next/cache";
import type { ZodError } from "zod";

import {
  ERROR_CODE,
  responseUtil,
  type ErrorResponse,
} from "@/core/api/response.util";
import { toFieldErrors } from "@/core/api/zod-error.util";
import { createActionSupport } from "@/features/auth/services/action-support.service";
import { CBT_MESSAGE } from "@/features/cbt/constants/cbt-message.const";
import { CBT_PATH } from "@/features/cbt/constants/cbt.const";
import { USER_ROLE } from "@/features/users/constants/users.const";

const support = createActionSupport("cbt");
export const denyCbtAccess = support.denyAccess;
export const runCbtTask = support.runAction;

export function buildValidationResponse(error: ZodError): ErrorResponse {
  return responseUtil.validationError(CBT_MESSAGE.INVALID_INPUT, toFieldErrors(error));
}

export function buildInvalidIdResponse(): ErrorResponse {
  return responseUtil.error(CBT_MESSAGE.INVALID_ID, null, ERROR_CODE.VALIDATION_FAILED);
}

export function refreshTeacherCbtViews(): void {
  revalidatePath(USER_ROLE.ADMIN.home, "layout");
  revalidatePath(USER_ROLE.TEACHER.home);
  revalidatePath(CBT_PATH.TASK);
  revalidatePath(CBT_PATH.RADAR);
}

export function refreshStudentCbtViews(): void {
  revalidatePath(USER_ROLE.STUDENT.home);
}