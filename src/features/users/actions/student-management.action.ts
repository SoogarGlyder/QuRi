"use server";

import {
  responseUtil,
  type ApiResponse,
} from "@/core/api/response.util";
import { authorizeAdminEditor } from "@/features/auth/services/guard.service";
import { USER_MANAGEMENT_MESSAGE } from "@/features/users/constants/user-management-message.const";
import { USER_ROLE } from "@/features/users/constants/users.const";
import {
  objectIdSchema,
  studentCreateSchema,
  studentPatchSchema,
  studentUpdateSchema,
} from "@/features/users/schemas/user-management.schema";
import {
  createStudentAccount,
  deleteStudentAccount as removeStudentAccount,
  updateStudentAccount,
} from "@/features/users/services/user-management.service";
import { SYSTEM_MESSAGE } from "@/shared/constants/ui.const";
import {
  buildCreateResponse,
  buildDeleteResponse,
  buildInvalidIdResponse,
  buildUpdateResponse,
  buildValidationResponse,
  denyManagementAccess,
  runManagementTask,
  toManagementActor,
  type AccountCredential,
} from "./management-action-support";

const STUDENT_UPDATE_COPY = {
  updatedMessage: USER_MANAGEMENT_MESSAGE.STUDENT_UPDATED,
  notFoundMessage: USER_MANAGEMENT_MESSAGE.STUDENT_NOT_FOUND,
} as const;

/** `editId === null` membuat akun baru, selain itu memperbarui akun dengan id tersebut. */
export async function saveStudentAccount(
  editId: string | null,
  payload: unknown,
): Promise<ApiResponse<AccountCredential | null>> {
  const context = await authorizeAdminEditor();
  if (!context) return denyManagementAccess();

  return runManagementTask(
    "save a student account",
    context.userId,
    SYSTEM_MESSAGE.SAVE_FAILED,
    async (): Promise<ApiResponse<AccountCredential | null>> => {
      const actor = toManagementActor(context);

      if (editId === null) {
        const parsedInput = studentCreateSchema.safeParse(payload);
        if (!parsedInput.success) return buildValidationResponse(parsedInput.error);

        const outcome = await createStudentAccount(actor, parsedInput.data);
        return buildCreateResponse(
          context,
          USER_ROLE.STUDENT.id,
          outcome,
          USER_MANAGEMENT_MESSAGE.STUDENT_CREATED,
        );
      }

      const parsedId = objectIdSchema.safeParse(editId);
      if (!parsedId.success) return buildInvalidIdResponse();

      const parsedInput = studentUpdateSchema.safeParse(payload);
      if (!parsedInput.success) return buildValidationResponse(parsedInput.error);

      const outcome = await updateStudentAccount(actor, parsedId.data, parsedInput.data);
      return buildUpdateResponse(
        context,
        USER_ROLE.STUDENT.id,
        parsedId.data,
        outcome,
        STUDENT_UPDATE_COPY,
      );
    },
  );
}

export async function patchStudentAccount(
  studentId: string,
  newData: unknown,
): Promise<ApiResponse<null>> {
  const context = await authorizeAdminEditor();
  if (!context) return denyManagementAccess();

  return runManagementTask(
    "patch a student account",
    context.userId,
    SYSTEM_MESSAGE.SAVE_FAILED,
    async (): Promise<ApiResponse<null>> => {
      const parsedId = objectIdSchema.safeParse(studentId);
      if (!parsedId.success) return buildInvalidIdResponse();

      const parsedInput = studentPatchSchema.safeParse(newData);
      if (!parsedInput.success) return buildValidationResponse(parsedInput.error);

      const outcome = await updateStudentAccount(
        toManagementActor(context),
        parsedId.data,
        parsedInput.data,
      );
      return buildUpdateResponse(
        context,
        USER_ROLE.STUDENT.id,
        parsedId.data,
        outcome,
        STUDENT_UPDATE_COPY,
      );
    },
  );
}

export async function deleteStudentAccount(
  studentId: string,
): Promise<ApiResponse<null>> {
  const context = await authorizeAdminEditor();
  if (!context) return denyManagementAccess();

  return runManagementTask(
    "delete a student account",
    context.userId,
    USER_MANAGEMENT_MESSAGE.DELETE_FAILED,
    async (): Promise<ApiResponse<null>> => {
      const parsedId = objectIdSchema.safeParse(studentId);
      if (!parsedId.success) return buildInvalidIdResponse();

      const outcome = await removeStudentAccount(toManagementActor(context), parsedId.data);
      return buildDeleteResponse(context, USER_ROLE.STUDENT.id, parsedId.data, outcome, {
        deletedMessage: USER_MANAGEMENT_MESSAGE.STUDENT_DELETED,
        partiallyDeletedMessage: USER_MANAGEMENT_MESSAGE.STUDENT_DELETED_PARTIALLY,
        notFoundMessage: USER_MANAGEMENT_MESSAGE.STUDENT_NOT_FOUND,
      });
    },
  );
}