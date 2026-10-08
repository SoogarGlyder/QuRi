"use server";

import { responseUtil, type ApiResponse } from "@/core/api/response.util";
import { authorizeSuperAdmin } from "@/features/auth/services/guard.service";
import { USER_MANAGEMENT_MESSAGE } from "@/features/users/constants/user-management-message.const";
import {
  USER_ROLE,
  type UserStatus,
} from "@/features/users/constants/users.const";
import {
  adminCreateSchema,
  adminUpdateSchema,
  objectIdSchema,
} from "@/features/users/schemas/user-management.schema";
import type { AdminListItem } from "@/features/users/schemas/user-record.schema";
import {
  createAdminAccount,
  deleteAdminAccount as removeAdminAccount,
  listAdminAccounts,
  updateAdminAccount,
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

export interface AdminRow {
  readonly _id: string;
  readonly name: string;
  readonly username: string;
  readonly phoneNumber: string;
  readonly branchCode: string;
  readonly status: UserStatus;
}

function toAdminRow(admin: AdminListItem): AdminRow {
  return {
    _id: admin.id,
    name: admin.name,
    username: admin.username,
    phoneNumber: admin.phoneNumber,
    branchCode: admin.branchCode,
    status: admin.status,
  };
}

export async function getAllAdmins(): Promise<ApiResponse<AdminRow[] | null>> {
  const context = await authorizeSuperAdmin();
  if (!context) return denyManagementAccess();

  return runManagementTask(
    "load admins",
    context.userId,
    USER_MANAGEMENT_MESSAGE.ADMINS_LOAD_FAILED,
    async (): Promise<ApiResponse<AdminRow[] | null>> => {
      const admins = await listAdminAccounts();

      return responseUtil.success(USER_MANAGEMENT_MESSAGE.ADMINS_LOADED, admins.map(toAdminRow));
    },
  );
}

/** `editId === null` membuat admin baru, selain itu memperbarui admin dengan id tersebut. */
export async function saveAdminAccount(
  editId: string | null,
  payload: unknown,
): Promise<ApiResponse<AccountCredential | null>> {
  const context = await authorizeSuperAdmin();
  if (!context) return denyManagementAccess();

  return runManagementTask(
    "save an admin account",
    context.userId,
    SYSTEM_MESSAGE.SAVE_FAILED,
    async (): Promise<ApiResponse<AccountCredential | null>> => {
      if (editId === null) {
        const parsedInput = adminCreateSchema.safeParse(payload);
        if (!parsedInput.success) return buildValidationResponse(parsedInput.error);

        const outcome = await createAdminAccount(parsedInput.data);
        return buildCreateResponse(
          context,
          USER_ROLE.ADMIN.id,
          outcome,
          USER_MANAGEMENT_MESSAGE.ADMIN_CREATED,
        );
      }

      const parsedId = objectIdSchema.safeParse(editId);
      if (!parsedId.success) return buildInvalidIdResponse();

      const parsedInput = adminUpdateSchema.safeParse(payload);
      if (!parsedInput.success) return buildValidationResponse(parsedInput.error);

      const outcome = await updateAdminAccount(
        toManagementActor(context),
        parsedId.data,
        parsedInput.data,
      );
      return buildUpdateResponse(context, USER_ROLE.ADMIN.id, parsedId.data, outcome, {
        updatedMessage: USER_MANAGEMENT_MESSAGE.ADMIN_UPDATED,
        notFoundMessage: USER_MANAGEMENT_MESSAGE.ADMIN_NOT_FOUND,
      });
    },
  );
}

export async function deleteAdminAccount(
  adminId: string,
): Promise<ApiResponse<null>> {
  const context = await authorizeSuperAdmin();
  if (!context) return denyManagementAccess();

  return runManagementTask(
    "delete an admin account",
    context.userId,
    USER_MANAGEMENT_MESSAGE.DELETE_FAILED,
    async (): Promise<ApiResponse<null>> => {
      const parsedId = objectIdSchema.safeParse(adminId);
      if (!parsedId.success) return buildInvalidIdResponse();

      const outcome = await removeAdminAccount(toManagementActor(context), parsedId.data);
      return buildDeleteResponse(context, USER_ROLE.ADMIN.id, parsedId.data, outcome, {
        deletedMessage: USER_MANAGEMENT_MESSAGE.ADMIN_DELETED,
        notFoundMessage: USER_MANAGEMENT_MESSAGE.ADMIN_NOT_FOUND,
      });
    },
  );
}