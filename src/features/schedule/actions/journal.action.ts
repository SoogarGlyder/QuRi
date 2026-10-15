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
  authorizeTeacher,
  type AuthContext,
} from "@/features/auth/services/guard.service";
import {
  JOURNAL_SKIP_MESSAGE,
  SCHEDULE_MESSAGE,
} from "@/features/schedule/constants/schedule-message.const";
import {
  adminJournalEntriesSchema,
  journalContentSchema,
  teacherJournalContentSchema,
  teacherJournalEntriesSchema,
  type JournalContent,
  type JournalEntry,
} from "@/features/schedule/schemas/journal.schema";
import { scheduleIdSchema } from "@/features/schedule/schemas/schedule.schema";
import {
  loadJournal,
  saveJournal,
  type SaveJournalOutcome,
} from "@/features/schedule/services/journal.service";
import type {
  JournalDetail,
  JournalSkipReason,
} from "@/features/schedule/types/journal.type";
import { SYSTEM_MESSAGE } from "@/shared/constants/ui.const";
import {
  buildInvalidIdResponse,
  buildValidationResponse,
  denyScheduleAccess,
  refreshScheduleViews,
  runScheduleTask,
} from "./schedule-action-support";

const logger = createLogger("journal.action");

export type { JournalStudentData } from "@/features/schedule/types/journal.type";
export type JournalDetailResult = JournalDetail;

export interface JournalSaveData {
  readonly updatedCount: number;
  readonly createdCount: number;
  readonly skipped: readonly {
    readonly studentId: string | null;
    readonly reason: JournalSkipReason;
    readonly message: string;
  }[];
}

async function respondWithJournal(
  context: AuthContext,
  scheduleId: string,
): Promise<ApiResponse<JournalDetail | null>> {
  const parsedId = scheduleIdSchema.safeParse(scheduleId);
  if (!parsedId.success) return buildInvalidIdResponse();

  return runScheduleTask(
    "load a journal",
    context.userId,
    SCHEDULE_MESSAGE.JOURNAL_LOAD_FAILED,
    async (): Promise<ApiResponse<JournalDetail | null>> => {
      const outcome = await loadJournal(context, parsedId.data);

      switch (outcome.status) {
        case "not_found":
          return responseUtil.error(SCHEDULE_MESSAGE.NOT_FOUND);
        case "denied":
          logger.warn("Journal access denied.", { actorId: context.userId, scheduleId: parsedId.data });
          return responseUtil.error(SYSTEM_MESSAGE.ACCESS_DENIED, null, ERROR_CODE.FORBIDDEN);
        case "ok":
          return responseUtil.success(SCHEDULE_MESSAGE.JOURNAL_LOADED, outcome.detail);
      }
    },
  );
}

function buildSaveResponse(
  context: AuthContext,
  scheduleId: string,
  outcome: SaveJournalOutcome,
): ApiResponse<JournalSaveData | null> {
  switch (outcome.status) {
    case "not_found":
      return responseUtil.error(SCHEDULE_MESSAGE.NOT_FOUND);
    case "denied":
      logger.warn("Journal write denied.", { actorId: context.userId, scheduleId });
      return responseUtil.error(SYSTEM_MESSAGE.ACCESS_DENIED, null, ERROR_CODE.FORBIDDEN);
    case "future_schedule":
      return responseUtil.error(SCHEDULE_MESSAGE.JOURNAL_FUTURE, null, ERROR_CODE.VALIDATION_FAILED);
    case "invalid_schedule_time":
      return responseUtil.error(SCHEDULE_MESSAGE.JOURNAL_INVALID_TIME);
    case "saved": {
      const { updatedCount, createdCount, skipped } = outcome.result;

      logger.info("Journal saved.", {
        actorId: context.userId,
        scheduleId,
        updatedCount,
        createdCount,
        skipped,
      });
      refreshScheduleViews();

      const suffix = skipped.length > 0 ? SCHEDULE_MESSAGE.JOURNAL_SKIPPED(skipped.length) : "";

      return responseUtil.success(`${SCHEDULE_MESSAGE.JOURNAL_SAVED}${suffix}`, {
        updatedCount,
        createdCount,
        skipped: skipped.map(({ studentId, reason }) => ({
          studentId,
          reason,
          message: JOURNAL_SKIP_MESSAGE[reason],
        })),
      });
    }
  }
}

function respondWithSave(
  context: AuthContext,
  scheduleId: string,
  content: JournalContent,
  entries: readonly JournalEntry[],
): Promise<ApiResponse<JournalSaveData | null>> {
  return runScheduleTask(
    "save a journal",
    context.userId,
    SYSTEM_MESSAGE.SAVE_FAILED,
    async (): Promise<ApiResponse<JournalSaveData | null>> =>
      buildSaveResponse(context, scheduleId, await saveJournal(context, { scheduleId, content, entries })),
  );
}

export async function getJournalDetail(
  scheduleId: string,
): Promise<ApiResponse<JournalDetail | null>> {
  const context = await authorizeAdminViewer();
  if (!context) return denyScheduleAccess();

  return respondWithJournal(context, scheduleId);
}

export async function getTeacherJournalDetail(
  scheduleId: string,
): Promise<ApiResponse<JournalDetail | null>> {
  const context = await authorizeTeacher();
  if (!context) return denyScheduleAccess();

  return respondWithJournal(context, scheduleId);
}

export async function saveAdminJournal(
  scheduleId: string,
  journalData: unknown,
  studentArray: unknown = [],
): Promise<ApiResponse<JournalSaveData | null>> {
  const context = await authorizeAdminEditor();
  if (!context) return denyScheduleAccess();

  const parsedId = scheduleIdSchema.safeParse(scheduleId);
  if (!parsedId.success) return buildInvalidIdResponse();

  const parsedContent = journalContentSchema.safeParse(journalData);
  if (!parsedContent.success) return buildValidationResponse(parsedContent.error);

  const parsedEntries = adminJournalEntriesSchema.safeParse(studentArray);
  if (!parsedEntries.success) return buildValidationResponse(parsedEntries.error);

  return respondWithSave(context, parsedId.data, parsedContent.data, parsedEntries.data);
}

export async function saveTeacherJournal(
  scheduleId: string,
  journalData: unknown,
  studentGrades: unknown = [],
): Promise<ApiResponse<JournalSaveData | null>> {
  const context = await authorizeTeacher();
  if (!context) return denyScheduleAccess();

  const parsedId = scheduleIdSchema.safeParse(scheduleId);
  if (!parsedId.success) return buildInvalidIdResponse();

  const parsedContent = teacherJournalContentSchema.safeParse(journalData);
  if (!parsedContent.success) return buildValidationResponse(parsedContent.error);

  const parsedEntries = teacherJournalEntriesSchema.safeParse(studentGrades);
  if (!parsedEntries.success) return buildValidationResponse(parsedEntries.error);

  return respondWithSave(context, parsedId.data, parsedContent.data, parsedEntries.data);
}