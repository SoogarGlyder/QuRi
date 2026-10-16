"use server";

import { revalidatePath } from "next/cache";

import {
  ERROR_CODE,
  responseUtil,
  type ApiResponse,
  type ErrorResponse,
} from "@/core/api/response.util";
import { toFieldErrors } from "@/core/api/zod-error.util";
import { createLogger, serializeError } from "@/core/observability/logger";
import { isSuperAdmin } from "@/features/auth/services/access-policy.service";
import {
  authorizeAdminEditor,
  type AuthContext,
} from "@/features/auth/services/guard.service";
import { getSession } from "@/features/auth/services/session.service";
import { USER_MESSAGE } from "@/features/users/constants/user-message.const";
import { USER_ROLE } from "@/features/users/constants/users.const";
import {
  studentRegistrationSchema,
  teacherRegistrationSchema,
} from "@/features/users/schemas/user-registration.schema";
import {
  createStudentAccount,
  createStudentAccountsInBulk,
  createTeacherAccount,
  type CreateAccountResult,
  type GeneratedCredential,
  type RegistrationActor,
  type SkippedRow,
} from "@/features/users/services/user-registration.service";
import { SYSTEM_MESSAGE } from "@/shared/constants/ui.const";
import { USER_REGISTRATION_LIMIT } from "@/features/users/constants/user-validation.const";


const logger = createLogger("user-registration.action");

export interface RegistrationCredential {
  readonly username: string;
  /** Terisi hanya bila password dibuat otomatis oleh server. */
  readonly temporaryPassword: string | null;
}

export interface BulkRegistrationData {
  readonly createdCount: number;
  readonly skippedRows: readonly SkippedRow[];
  readonly generatedCredentials: readonly GeneratedCredential[];
}

interface RegistrationCopy {
  readonly createdMessage: string;
  readonly duplicateMessage: string;
}

function toRegistrationActor(actor: AuthContext): RegistrationActor {
  return { branchCode: actor.branchCode, isSuperAdmin: isSuperAdmin(actor) };
}

async function denyAdminEditorAccess(): Promise<ErrorResponse> {
  const session = await getSession();

  return responseUtil.error(
    session ? SYSTEM_MESSAGE.ACCESS_DENIED : SYSTEM_MESSAGE.SESSION_EXPIRED,
    null,
    ERROR_CODE.FORBIDDEN,
  );
}

function refreshAdminPages(): void {
  // Coarse tapi benar: me-revalidate seluruh layout /admin. Persempit dengan tag setelah
  // pola pengambilan data halaman daftar direview.
  revalidatePath(USER_ROLE.ADMIN.home, "layout");
}

function buildRegistrationResponse(
  actor: AuthContext,
  role: string,
  result: CreateAccountResult,
  copy: RegistrationCopy,
): ApiResponse<RegistrationCredential | null> {
  switch (result.status) {
    case "duplicate":
      return responseUtil.error(copy.duplicateMessage, null, ERROR_CODE.DUPLICATE);
    case "branch_rejected":
      return responseUtil.error(USER_MESSAGE[result.reason], null, ERROR_CODE.FORBIDDEN);
    case "created": {
      logger.info("User account created.", {
        actorId: actor.userId,
        createdUserId: result.userId,
        role,
      });
      refreshAdminPages();

      const message =
        result.temporaryPassword === null
          ? copy.createdMessage
          : `${copy.createdMessage} Password awal: ${result.temporaryPassword}`;

      return responseUtil.success(message, {
        username: result.username,
        temporaryPassword: result.temporaryPassword,
      });
    }
  }
}

export async function registerStudent(
  input: unknown,
): Promise<ApiResponse<RegistrationCredential | null>> {
  const actor = await authorizeAdminEditor();
  if (!actor) return denyAdminEditorAccess();

  const parsedInput = studentRegistrationSchema.safeParse(input);
  if (!parsedInput.success) {
    return responseUtil.validationError(USER_MESSAGE.INVALID_INPUT, toFieldErrors(parsedInput.error));
  }

  try {
    const result = await createStudentAccount(toRegistrationActor(actor), parsedInput.data);

    return buildRegistrationResponse(actor, USER_ROLE.STUDENT.id, result, {
      createdMessage: USER_MESSAGE.STUDENT_CREATED,
      duplicateMessage: USER_MESSAGE.DUPLICATE_STUDENT,
    });
  } catch (error: unknown) {
    logger.error("Failed to register a student.", { actorId: actor.userId, error: serializeError(error) });
    return responseUtil.error(SYSTEM_MESSAGE.SAVE_FAILED, error);
  }
}

export async function registerTeacher(
  input: unknown,
): Promise<ApiResponse<RegistrationCredential | null>> {
  const actor = await authorizeAdminEditor();
  if (!actor) return denyAdminEditorAccess();

  const parsedInput = teacherRegistrationSchema.safeParse(input);
  if (!parsedInput.success) {
    return responseUtil.validationError(USER_MESSAGE.INVALID_INPUT, toFieldErrors(parsedInput.error));
  }

  try {
    const result = await createTeacherAccount(toRegistrationActor(actor), parsedInput.data);

    return buildRegistrationResponse(actor, USER_ROLE.TEACHER.id, result, {
      createdMessage: USER_MESSAGE.TEACHER_CREATED,
      duplicateMessage: USER_MESSAGE.DUPLICATE_TEACHER,
    });
  } catch (error: unknown) {
    logger.error("Failed to register a teacher.", { actorId: actor.userId, error: serializeError(error) });
    return responseUtil.error(SYSTEM_MESSAGE.SAVE_FAILED, error);
  }
}

export async function registerStudentsInBulk(
  input: unknown,
): Promise<ApiResponse<BulkRegistrationData | null>> {
  const actor = await authorizeAdminEditor();
  if (!actor) return denyAdminEditorAccess();

  if (!Array.isArray(input) || input.length === 0) {
    return responseUtil.error(USER_MESSAGE.BULK_EMPTY, null, ERROR_CODE.VALIDATION_FAILED);
  }

  const rawRows: readonly unknown[] = input;

  if (rawRows.length > USER_REGISTRATION_LIMIT.MAX_BULK_STUDENTS) {
    return responseUtil.error(
      `Maksimal ${USER_REGISTRATION_LIMIT.MAX_BULK_STUDENTS} siswa per upload. Anda mencoba upload ${rawRows.length}.`,
      null,
      ERROR_CODE.PAYLOAD_TOO_LARGE,
    );
  }

  try {
    const outcome = await createStudentAccountsInBulk(toRegistrationActor(actor), rawRows);

    logger.info("Bulk student registration finished.", {
      actorId: actor.userId,
      requestedCount: outcome.requestedCount,
      createdCount: outcome.createdCount,
      skippedCount: outcome.skippedRows.length,
      hasConflict: outcome.hasConflict,
    });

    if (outcome.createdCount > 0 || outcome.hasConflict) refreshAdminPages();

    const data: BulkRegistrationData = {
      createdCount: outcome.createdCount,
      skippedRows: outcome.skippedRows,
      generatedCredentials: outcome.generatedCredentials,
    };

    if (outcome.hasConflict) return responseUtil.success(USER_MESSAGE.BULK_CONFLICT, data);

    const summary = `${outcome.createdCount} dari ${outcome.requestedCount} siswa berhasil didaftarkan.`;
    const skippedNote =
      outcome.skippedRows.length > 0 ? ` ${outcome.skippedRows.length} baris dilewati.` : "";

    return responseUtil.success(`${summary}${skippedNote}`, data);
  } catch (error: unknown) {
    logger.error("Failed to run bulk student registration.", { actorId: actor.userId, error: serializeError(error) });
    return responseUtil.error(SYSTEM_MESSAGE.SAVE_FAILED, error);
  }
}