"use server";

import {
  ERROR_CODE,
  responseUtil,
  type ApiResponse,
} from "@/core/api/response.util";
import { createLogger } from "@/core/observability/logger";
import {
  authorizeAdminEditor,
  authorizeAdminViewer,
  type AuthContext,
} from "@/features/auth/services/guard.service";
import { buildBranchFilter } from "@/features/auth/services/access-policy.service";
import {
  SCHEDULE_BATCH_MESSAGE,
  SCHEDULE_BATCH_REJECTION_MESSAGE,
} from "@/features/schedule/constants/schedule-batch.const";
import { SCHEDULE_MESSAGE } from "@/features/schedule/constants/schedule-message.const";
import type { ScheduleRecord } from "@/features/schedule/repositories/schedule.repository";
import {
  parseScheduleBatch,
  scheduleCreateSchema,
  scheduleIdSchema,
  scheduleListInputSchema,
  scheduleUpdateSchema,
} from "@/features/schedule/schemas/schedule.schema";
import { formatBatchRowMessage } from "@/features/schedule/services/schedule-batch-policy.service";
import {
  createSchedule as createScheduleEntry,
  createSchedulesBatch,
  deleteSchedule as deleteScheduleEntry,
  listSchedules,
  updateSchedule as updateScheduleEntry,
  type CreateScheduleOutcome,
  type DeleteScheduleOutcome,
  type UpdateScheduleFailure,
} from "@/features/schedule/services/schedule-management.service";
import { findTeachers } from "@/features/users";
import { TEACHER_RANK } from "@/features/users/constants/users.const";
import { USER_ROLE } from "@/features/users/constants/users.const";
import { SYSTEM_MESSAGE } from "@/shared/constants/ui.const";
import { timeUtil } from "@/shared/utils/time.util";
import { revalidatePath } from "next/cache";
import {
  buildInvalidIdResponse,
  buildValidationResponse,
  denyScheduleAccess,
  refreshScheduleViews,
  runScheduleTask,
} from "./schedule-action-support";

const logger = createLogger("schedule-management.action");

export interface ScheduleWithTeacher {
  readonly _id: string;
  readonly branchCode: string;
  readonly targetClass: string;
  readonly date: Date;
  readonly subjectName: string;
  readonly meetingNumber: number;
  readonly startTime: string;
  readonly endTime: string;
  readonly chapter?: string | null;
  readonly subChapter?: string | null;
  readonly teacherName: string;
  readonly teacherCode: string;
  readonly teacherId: {
    readonly _id: string;
    readonly name: string;
    readonly teacherCode: string;
    readonly branchCode: string;
  } | null;
}

export interface CompactTeacher {
  readonly _id: string;
  readonly name: string;
  readonly username: string;
  readonly participantId: string;
  readonly teacherCode: string | null;
  readonly phoneNumber: string;
  readonly rank: string;
  readonly status: string;
  readonly createdAt: Date;
  readonly branchCode: string;
}

function toScheduleWithTeacher(schedule: ScheduleRecord): ScheduleWithTeacher {
  return {
    _id: schedule.id,
    branchCode: schedule.branchCode,
    targetClass: schedule.targetClass,
    date: schedule.date,
    subjectName: schedule.subjectName,
    meetingNumber: schedule.meetingNumber,
    startTime: schedule.startTime,
    endTime: schedule.endTime,
    chapter: schedule.chapter,
    subChapter: schedule.subChapter,
    teacherName: schedule.teacherName,
    teacherCode: schedule.teacherCode,
    teacherId: {
      _id: schedule.teacherId,
      name: schedule.teacherName,
      teacherCode: schedule.teacherCode,
      branchCode: schedule.branchCode,
    },
  };
}

function buildCreateFailure(outcome: Exclude<CreateScheduleOutcome, { status: "created" }>, keyword: string) {
  switch (outcome.status) {
    case "teacher_not_found":
      return responseUtil.error(SCHEDULE_MESSAGE.TEACHER_NOT_FOUND(keyword));
    case "teacher_ambiguous":
      return responseUtil.error(SCHEDULE_MESSAGE.TEACHER_AMBIGUOUS);
    case "teacher_without_code":
      return responseUtil.error(SCHEDULE_MESSAGE.TEACHER_WITHOUT_CODE);
    case "class_overlap":
      return responseUtil.error(SCHEDULE_MESSAGE.CLASS_OVERLAP, null, ERROR_CODE.DUPLICATE);
  }
}

function buildUpdateFailure(
  context: AuthContext,
  scheduleId: string,
  teacherKeyword: string | undefined,
  outcome: UpdateScheduleFailure,
) {
  switch (outcome.status) {
    case "not_found":
      return responseUtil.error(SCHEDULE_MESSAGE.NOT_FOUND);
    case "denied":
      logger.warn("Schedule update denied.", { actorId: context.userId, scheduleId });
      return responseUtil.error(SYSTEM_MESSAGE.ACCESS_DENIED, null, ERROR_CODE.FORBIDDEN);
    case "invalid_time_range":
      return responseUtil.error(SCHEDULE_MESSAGE.INVALID_TIME_RANGE, null, ERROR_CODE.VALIDATION_FAILED);
    case "has_attendance":
      return responseUtil.error(
        SCHEDULE_MESSAGE.HAS_ATTENDANCE_EDIT(outcome.sessionCount),
        null,
        ERROR_CODE.FORBIDDEN,
      );
    case "class_overlap":
      return responseUtil.error(SCHEDULE_MESSAGE.CLASS_OVERLAP, null, ERROR_CODE.DUPLICATE);
    case "teacher_not_found":
      return responseUtil.error(SCHEDULE_MESSAGE.TEACHER_NOT_FOUND(teacherKeyword ?? ""));
    case "teacher_ambiguous":
      return responseUtil.error(SCHEDULE_MESSAGE.TEACHER_AMBIGUOUS);
    case "teacher_without_code":
      return responseUtil.error(SCHEDULE_MESSAGE.TEACHER_WITHOUT_CODE);
    case "teacher_branch_mismatch":
      return responseUtil.error(SCHEDULE_MESSAGE.TEACHER_BRANCH_MISMATCH, null, ERROR_CODE.FORBIDDEN);
  }
}

function buildDeleteFailure(
  context: AuthContext,
  scheduleId: string,
  outcome: Exclude<DeleteScheduleOutcome, { status: "deleted" }>,
) {
  switch (outcome.status) {
    case "not_found":
      return responseUtil.error(SCHEDULE_MESSAGE.NOT_FOUND);
    case "denied":
      logger.warn("Schedule deletion denied.", { actorId: context.userId, scheduleId });
      return responseUtil.error(SYSTEM_MESSAGE.ACCESS_DENIED, null, ERROR_CODE.FORBIDDEN);
    case "has_attendance":
      return responseUtil.error(
        SCHEDULE_MESSAGE.HAS_ATTENDANCE_DELETE(outcome.sessionCount),
        null,
        ERROR_CODE.FORBIDDEN,
      );
  }
}

/** Seluruh tahun ajaran secara default; `from`/`to` (YYYY-MM-DD) membatasi rentang. */
export async function getAllSchedules(
  input?: unknown,
): Promise<ApiResponse<ScheduleWithTeacher[] | null>> {
  const context = await authorizeAdminViewer();
  if (!context) return denyScheduleAccess();

  const parsedInput = scheduleListInputSchema.safeParse(input ?? {});
  if (!parsedInput.success) return buildValidationResponse(parsedInput.error);
  const { from, to } = parsedInput.data;

  return runScheduleTask(
    "load schedules",
    context.userId,
    SCHEDULE_MESSAGE.SCHEDULES_LOAD_FAILED,
    async (): Promise<ApiResponse<ScheduleWithTeacher[] | null>> => {
      const schedules = await listSchedules(context, {
        ...(from !== undefined && { start: timeUtil.getDayRange(from).start }),
        ...(to !== undefined && { end: timeUtil.getDayRange(to).end }),
      });

      return responseUtil.success(
        SCHEDULE_MESSAGE.SCHEDULES_LOADED,
        schedules.map(toScheduleWithTeacher),
      );
    },
  );
}

export async function getBranchTeachers(): Promise<ApiResponse<CompactTeacher[] | null>> {
  const context = await authorizeAdminViewer();
  if (!context) return denyScheduleAccess();

  return runScheduleTask(
    "load branch teachers",
    context.userId,
    SCHEDULE_MESSAGE.TEACHERS_LOAD_FAILED,
    async (): Promise<ApiResponse<CompactTeacher[] | null>> => {
      const teachers = await findTeachers(buildBranchFilter(context));

      return responseUtil.success(
        SCHEDULE_MESSAGE.TEACHERS_LOADED,
        teachers.map((teacher) => ({
          _id: teacher.id,
          name: teacher.name,
          username: teacher.username,
          participantId: teacher.participantId,
          teacherCode: teacher.teacherCode,
          phoneNumber: teacher.phoneNumber,
          rank: teacher.rank ?? TEACHER_RANK.FREELANCE,
          status: teacher.status,
          createdAt: teacher.createdAt ?? new Date(0),
          branchCode: teacher.branchCode,
        })),
      );
    },
  );
}

export async function createSchedule(input: unknown): Promise<ApiResponse<null>> {
  const context = await authorizeAdminEditor();
  if (!context) return denyScheduleAccess();

  const parsedInput = scheduleCreateSchema.safeParse(input);
  if (!parsedInput.success) return buildValidationResponse(parsedInput.error);

  return runScheduleTask(
    "create a schedule",
    context.userId,
    SYSTEM_MESSAGE.SAVE_FAILED,
    async (): Promise<ApiResponse<null>> => {
      const outcome = await createScheduleEntry(context, parsedInput.data);
      if (outcome.status !== "created") return buildCreateFailure(outcome, parsedInput.data.teacher);

      logger.info("Schedule created.", {
        actorId: context.userId,
        scheduleId: outcome.scheduleId,
        teacherId: outcome.teacherId,
        branchCode: outcome.branchCode,
      });
      refreshScheduleViews();

      return responseUtil.success(SYSTEM_MESSAGE.SAVE_SUCCESS);
    },
  );
}

export async function createScheduleBatch(
  schedules: unknown,
): Promise<ApiResponse<{ readonly savedCount: number } | null>> {
  const actor = await authorizeAdminEditor();
  if (!actor) return denyScheduleAccess();

  const parsed = parseScheduleBatch(schedules);
  if (!parsed.ok) {
    return responseUtil.error(
      formatBatchRowMessage(parsed.rowNumber, parsed.message),
      null,
      ERROR_CODE.VALIDATION_FAILED,
    );
  }

  return runScheduleTask(
    "create a schedule batch",
    actor.userId,
    SCHEDULE_BATCH_MESSAGE.FAILED,
    async (): Promise<ApiResponse<{ readonly savedCount: number } | null>> => {
      const outcome = await createSchedulesBatch(actor, parsed.rows);

      if (outcome.status === "rejected") {
        const isClash = outcome.reason === "class_overlap" || outcome.reason === "overlap_in_batch";

        return responseUtil.error(
          formatBatchRowMessage(outcome.rowNumber, SCHEDULE_BATCH_REJECTION_MESSAGE[outcome.reason]),
          null,
          isClash ? ERROR_CODE.DUPLICATE : ERROR_CODE.VALIDATION_FAILED,
        );
      }

      logger.info("Schedule batch created.", {
        actorId: actor.userId,
        savedCount: outcome.savedCount,
        branchCodes: outcome.branchCodes,
      });
      revalidatePath(USER_ROLE.ADMIN.home, "layout");

      return responseUtil.success(SYSTEM_MESSAGE.SAVE_SUCCESS, { savedCount: outcome.savedCount });
    },
  );
}

export async function updateSchedule(
  scheduleId: string,
  newData: unknown,
): Promise<ApiResponse<null>> {
  const context = await authorizeAdminEditor();
  if (!context) return denyScheduleAccess();

  const parsedId = scheduleIdSchema.safeParse(scheduleId);
  if (!parsedId.success) return buildInvalidIdResponse();

  const parsedInput = scheduleUpdateSchema.safeParse(newData);
  if (!parsedInput.success) return buildValidationResponse(parsedInput.error);

  return runScheduleTask(
    "update a schedule",
    context.userId,
    SCHEDULE_MESSAGE.UPDATE_FAILED,
    async (): Promise<ApiResponse<null>> => {
      const outcome = await updateScheduleEntry(context, parsedId.data, parsedInput.data);

      if (outcome.status === "unchanged") return responseUtil.success(SCHEDULE_MESSAGE.NOTHING_TO_UPDATE);
      if (outcome.status !== "updated") {
        return buildUpdateFailure(context, parsedId.data, parsedInput.data.teacher, outcome);
      }

      logger.info("Schedule updated.", {
        actorId: context.userId,
        scheduleId: parsedId.data,
        changedFields: outcome.changedFields,
        isTeacherChanged: outcome.changedFields.includes("teacher"),
      });
      refreshScheduleViews();

      return responseUtil.success(SCHEDULE_MESSAGE.UPDATED);
    },
  );
}

export async function deleteSchedule(scheduleId: string): Promise<ApiResponse<null>> {
  const context = await authorizeAdminEditor();
  if (!context) return denyScheduleAccess();

  const parsedId = scheduleIdSchema.safeParse(scheduleId);
  if (!parsedId.success) return buildInvalidIdResponse();

  return runScheduleTask(
    "delete a schedule",
    context.userId,
    SCHEDULE_MESSAGE.DELETE_FAILED,
    async (): Promise<ApiResponse<null>> => {
      const outcome = await deleteScheduleEntry(context, parsedId.data);
      if (outcome.status !== "deleted") return buildDeleteFailure(context, parsedId.data, outcome);

      logger.info("Schedule deleted.", { actorId: context.userId, scheduleId: parsedId.data });
      refreshScheduleViews();

      return responseUtil.success(SCHEDULE_MESSAGE.DELETED);
    },
  );
}