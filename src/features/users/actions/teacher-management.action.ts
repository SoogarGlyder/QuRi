"use server";

import {
  ERROR_CODE,
  responseUtil,
  type ApiResponse,
} from "@/core/api/response.util";
import {
  authorizeAdminEditor,
  authorizeAdminViewer,
} from "@/features/auth/services/guard.service";
import { USER_MESSAGE } from "@/features/users/constants/user-message.const";
import { USER_MANAGEMENT_MESSAGE } from "@/features/users/constants/user-management-message.const";
import { USER_REGISTRATION_LIMIT } from "@/features/users/constants/user-validation.const";
import {
  USER_ROLE,
  type TeacherRank,
  type UserStatus,
} from "@/features/users/constants/users.const";
import {
  objectIdSchema,
  teacherCreateSchema,
  teacherUpdateSchema,
} from "@/features/users/schemas/user-management.schema";
import type { TeacherListItem } from "@/features/users/schemas/user-record.schema";
import {
  createTeacherAccount,
  createTeacherAccountsInBulk,
  deleteTeacherAccount as removeTeacherAccount,
  listTeacherAccounts,
  updateTeacherAccount,
} from "@/features/users/services/user-management.service";
import type { GeneratedCredential, SkippedRow } from "@/features/users/services/user-registration.service";
import { SYSTEM_LABEL, SYSTEM_MESSAGE } from "@/shared/constants/ui.const";
import {
  buildCreateResponse,
  buildDeleteResponse,
  buildInvalidIdResponse,
  buildUpdateResponse,
  buildValidationResponse,
  denyManagementAccess,
  refreshAdminPages,
  runManagementTask,
  toManagementActor,
  type AccountCredential,
} from "./management-action-support";

export interface TeacherRow {
  readonly _id: string;
  readonly name: string;
  readonly teacherCode: string;
  readonly username: string;
  readonly phoneNumber: string;
  readonly rank: TeacherRank | undefined;
  readonly status: UserStatus;
  readonly branchCode: string;
}

export interface BulkTeacherData {
  readonly createdCount: number;
  /** Satu baris teks per baris yang dilewati, mis. "Baris 3: Duplikat di dalam file." */
  readonly report: readonly string[];
  readonly skippedRows: readonly SkippedRow[];
  readonly generatedCredentials: readonly GeneratedCredential[];
}

function toTeacherRow(teacher: TeacherListItem): TeacherRow {
  return {
    _id: teacher.id,
    name: teacher.name,
    teacherCode: teacher.teacherCode ?? SYSTEM_LABEL.EMPTY_DATA,
    username: teacher.username,
    phoneNumber: teacher.phoneNumber,
    rank: teacher.rank,
    status: teacher.status,
    branchCode: teacher.branchCode,
  };
}

export async function getAllTeachers(): Promise<ApiResponse<TeacherRow[] | null>> {
  const context = await authorizeAdminViewer();
  if (!context) return denyManagementAccess();

  return runManagementTask(
    "load teachers",
    context.userId,
    USER_MANAGEMENT_MESSAGE.TEACHERS_LOAD_FAILED,
    async (): Promise<ApiResponse<TeacherRow[] | null>> => {
      const teachers = await listTeacherAccounts(toManagementActor(context));

      return responseUtil.success(
        USER_MANAGEMENT_MESSAGE.TEACHERS_LOADED,
        teachers.map(toTeacherRow),
      );
    },
  );
}

/** `editId === null` membuat akun baru, selain itu memperbarui akun dengan id tersebut. */
export async function saveTeacherAccount(
  editId: string | null,
  payload: unknown,
): Promise<ApiResponse<AccountCredential | null>> {
  const context = await authorizeAdminEditor();
  if (!context) return denyManagementAccess();

  return runManagementTask(
    "save a teacher account",
    context.userId,
    SYSTEM_MESSAGE.SAVE_FAILED,
    async (): Promise<ApiResponse<AccountCredential | null>> => {
      const actor = toManagementActor(context);

      if (editId === null) {
        const parsedInput = teacherCreateSchema.safeParse(payload);
        if (!parsedInput.success) return buildValidationResponse(parsedInput.error);

        const outcome = await createTeacherAccount(actor, parsedInput.data);
        return buildCreateResponse(
          context,
          USER_ROLE.TEACHER.id,
          outcome,
          USER_MANAGEMENT_MESSAGE.TEACHER_CREATED,
        );
      }

      const parsedId = objectIdSchema.safeParse(editId);
      if (!parsedId.success) return buildInvalidIdResponse();

      const parsedInput = teacherUpdateSchema.safeParse(payload);
      if (!parsedInput.success) return buildValidationResponse(parsedInput.error);

      const outcome = await updateTeacherAccount(actor, parsedId.data, parsedInput.data);
      return buildUpdateResponse(context, USER_ROLE.TEACHER.id, parsedId.data, outcome, {
        updatedMessage: USER_MANAGEMENT_MESSAGE.TEACHER_UPDATED,
        notFoundMessage: USER_MANAGEMENT_MESSAGE.TEACHER_NOT_FOUND,
      });
    },
  );
}

export async function bulkAddTeachers(
  rows: unknown,
): Promise<ApiResponse<BulkTeacherData | null>> {
  const context = await authorizeAdminEditor();
  if (!context) return denyManagementAccess();

  if (!Array.isArray(rows) || rows.length === 0) {
    return responseUtil.error(USER_MESSAGE.BULK_EMPTY, null, ERROR_CODE.VALIDATION_FAILED);
  }

  const rawRows: readonly unknown[] = rows;

  if (rawRows.length > USER_REGISTRATION_LIMIT.MAX_BULK_TEACHERS) {
    return responseUtil.error(
      `Maksimal ${USER_REGISTRATION_LIMIT.MAX_BULK_TEACHERS} pengajar per upload. Anda mencoba upload ${rawRows.length}.`,
      null,
      ERROR_CODE.PAYLOAD_TOO_LARGE,
    );
  }

  return runManagementTask(
    "bulk add teachers",
    context.userId,
    USER_MANAGEMENT_MESSAGE.BULK_FAILED,
    async (): Promise<ApiResponse<BulkTeacherData | null>> => {
      const outcome = await createTeacherAccountsInBulk(toManagementActor(context), rawRows);

      if (outcome.createdCount > 0 || outcome.hasConflict) refreshAdminPages();

      const data: BulkTeacherData = {
        createdCount: outcome.createdCount,
        report: outcome.skippedRows.map(({ rowNumber, reason }) => `Baris ${rowNumber}: ${reason}`),
        skippedRows: outcome.skippedRows,
        generatedCredentials: outcome.generatedCredentials,
      };

      if (outcome.hasConflict) {
        return responseUtil.success(USER_MANAGEMENT_MESSAGE.TEACHER_BULK_CONFLICT, data);
      }

      return responseUtil.success(
        `Selesai: ${outcome.createdCount} berhasil terdaftar, ${outcome.skippedRows.length} dilewati.`,
        data,
      );
    },
  );
}

export async function deleteTeacherAccount(
  teacherId: string,
): Promise<ApiResponse<null>> {
  const context = await authorizeAdminEditor();
  if (!context) return denyManagementAccess();

  return runManagementTask(
    "delete a teacher account",
    context.userId,
    USER_MANAGEMENT_MESSAGE.DELETE_FAILED,
    async (): Promise<ApiResponse<null>> => {
      const parsedId = objectIdSchema.safeParse(teacherId);
      if (!parsedId.success) return buildInvalidIdResponse();

      const outcome = await removeTeacherAccount(toManagementActor(context), parsedId.data);
      return buildDeleteResponse(context, USER_ROLE.TEACHER.id, parsedId.data, outcome, {
        deletedMessage: USER_MANAGEMENT_MESSAGE.TEACHER_DELETED,
        notFoundMessage: USER_MANAGEMENT_MESSAGE.TEACHER_NOT_FOUND,
      });
    },
  );
}