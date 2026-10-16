"use server";

import {
  ERROR_CODE,
  responseUtil,
  type ApiResponse,
} from "@/core/api/response.util";
import { createLogger } from "@/core/observability/logger";
import { authorizeTeacher } from "@/features/auth/services/guard.service";
import { CBT_MESSAGE } from "@/features/cbt/constants/cbt-message.const";
import {
  applyClassQuizSchema,
  distributeQuizSchema,
} from "@/features/cbt/schemas/quiz-assignment.schema";
import { scheduleIdSchema } from "@/features/cbt/schemas/quiz-attempt.schema";
import {
  applyClassQuizToSchedule,
  distributeQuizToTargets,
  loadScheduleQuizStatus,
  removeClassQuizFromSchedule,
} from "@/features/cbt/services/quiz-assignment.service";
import {
  buildInvalidIdResponse,
  buildValidationResponse,
  denyCbtAccess,
  refreshTeacherCbtViews,
  runCbtTask,
} from "./cbt-action-support";

const logger = createLogger("quiz-assignment.action");

export interface ScheduleQuizStatusDTO {
  readonly hasQuiz: boolean;
  readonly quizId?: string;
  readonly title?: string;
  readonly questionsCount?: number;
  readonly durationMinutes?: number;
}

const BANK_FAILURE_MESSAGE = {
  bank_not_found: CBT_MESSAGE.BANK_NOT_FOUND,
  bank_denied: CBT_MESSAGE.BANK_USE_DENIED,
  bank_empty: CBT_MESSAGE.BANK_EMPTY,
} as const;

const SCHEDULE_FAILURE_MESSAGE = {
  schedule_not_found: CBT_MESSAGE.SCHEDULE_NOT_FOUND,
  schedule_denied: CBT_MESSAGE.SCHEDULE_DENIED,
} as const;

export async function applyClassQuiz(
  bankId: string,
  scheduleId: string,
  durationOverwrite?: number,
): Promise<ApiResponse<null>> {
  const actor = await authorizeTeacher();
  if (!actor) return denyCbtAccess();

  const parsedInput = applyClassQuizSchema.safeParse({ bankId, scheduleId, durationOverwrite });
  if (!parsedInput.success) return buildValidationResponse(parsedInput.error);

  return runCbtTask(
    "apply a class quiz",
    actor.userId,
    CBT_MESSAGE.QUIZ_APPLY_FAILED,
    async (): Promise<ApiResponse<null>> => {
      const outcome = await applyClassQuizToSchedule(actor, parsedInput.data);

      switch (outcome.status) {
        case "schedule_not_found":
        case "schedule_denied":
          return responseUtil.error(SCHEDULE_FAILURE_MESSAGE[outcome.status], null, ERROR_CODE.FORBIDDEN);
        case "bank_not_found":
        case "bank_denied":
        case "bank_empty":
          return responseUtil.error(BANK_FAILURE_MESSAGE[outcome.status]);
        case "schedule_past":
          return responseUtil.error(CBT_MESSAGE.SCHEDULE_PAST);
        case "already_started":
          return responseUtil.error(CBT_MESSAGE.QUIZ_STARTED_LOCK, null, ERROR_CODE.FORBIDDEN);
        case "applied":
          logger.info("Class quiz applied.", {
            actorId: actor.userId,
            scheduleId: parsedInput.data.scheduleId,
            bankId: parsedInput.data.bankId,
            quizId: outcome.quizId,
            isReplacement: outcome.isReplacement,
            branchCode: outcome.branchCode,
          });
          refreshTeacherCbtViews();
          return responseUtil.success(CBT_MESSAGE.QUIZ_APPLIED);
      }
    },
  );
}

export async function distributeIndependentQuiz(
  bankId: string,
  targetType: string,
  target: unknown,
  durationOverwrite?: number,
): Promise<ApiResponse<null>> {
  const actor = await authorizeTeacher();
  if (!actor) return denyCbtAccess();

  const parsedInput = distributeQuizSchema.safeParse({
    bankId,
    targetType: typeof targetType === "string" ? targetType.trim() : targetType,
    target,
    durationOverwrite,
  });
  if (!parsedInput.success) return buildValidationResponse(parsedInput.error);

  return runCbtTask(
    "distribute an independent quiz",
    actor.userId,
    CBT_MESSAGE.QUIZ_DISTRIBUTE_FAILED,
    async (): Promise<ApiResponse<null>> => {
      const outcome = await distributeQuizToTargets(actor, parsedInput.data);

      switch (outcome.status) {
        case "bank_not_found":
        case "bank_denied":
        case "bank_empty":
          return responseUtil.error(BANK_FAILURE_MESSAGE[outcome.status]);
        case "unknown_students":
          return responseUtil.error(
            CBT_MESSAGE.UNKNOWN_STUDENTS(outcome.missingCount),
            null,
            ERROR_CODE.VALIDATION_FAILED,
          );
        case "distributed":
          logger.info("Independent quiz distributed.", {
            actorId: actor.userId,
            bankId: parsedInput.data.bankId,
            quizId: outcome.quizId,
            targetType: parsedInput.data.targetType,
          });
          refreshTeacherCbtViews();
          return responseUtil.success(CBT_MESSAGE.QUIZ_DISTRIBUTED);
      }
    },
  );
}

export async function removeClassQuiz(scheduleId: string): Promise<ApiResponse<null>> {
  const actor = await authorizeTeacher();
  if (!actor) return denyCbtAccess();

  const parsedId = scheduleIdSchema.safeParse(scheduleId);
  if (!parsedId.success) return buildInvalidIdResponse();

  return runCbtTask(
    "remove a class quiz",
    actor.userId,
    CBT_MESSAGE.QUIZ_REMOVE_FAILED,
    async (): Promise<ApiResponse<null>> => {
      const outcome = await removeClassQuizFromSchedule(actor, parsedId.data);

      switch (outcome.status) {
        case "schedule_not_found":
        case "schedule_denied":
          return responseUtil.error(SCHEDULE_FAILURE_MESSAGE[outcome.status], null, ERROR_CODE.FORBIDDEN);
        case "no_quiz":
          return responseUtil.error(CBT_MESSAGE.NO_QUIZ_ON_SCHEDULE);
        case "already_started":
          return responseUtil.error(CBT_MESSAGE.QUIZ_STARTED_LOCK, null, ERROR_CODE.FORBIDDEN);
        case "removed":
          logger.info("Class quiz removed.", { actorId: actor.userId, scheduleId: parsedId.data });
          refreshTeacherCbtViews();
          return responseUtil.success(CBT_MESSAGE.QUIZ_REMOVED);
      }
    },
  );
}

export async function getScheduleQuizStatus(
  scheduleId: string,
): Promise<ApiResponse<ScheduleQuizStatusDTO | null>> {
  const actor = await authorizeTeacher();
  if (!actor) return denyCbtAccess();

  const parsedId = scheduleIdSchema.safeParse(scheduleId);
  if (!parsedId.success) return buildInvalidIdResponse();

  return runCbtTask(
    "load the quiz status of a schedule",
    actor.userId,
    CBT_MESSAGE.SCHEDULE_QUIZ_FAILED,
    async (): Promise<ApiResponse<ScheduleQuizStatusDTO | null>> => {
      const outcome = await loadScheduleQuizStatus(actor, parsedId.data);

      if (outcome.status !== "ok") {
        return responseUtil.error(SCHEDULE_FAILURE_MESSAGE[outcome.status], null, ERROR_CODE.FORBIDDEN);
      }
      if (outcome.quiz === null) {
        return responseUtil.success(CBT_MESSAGE.SCHEDULE_QUIZ_NONE, { hasQuiz: false });
      }

      return responseUtil.success(CBT_MESSAGE.SCHEDULE_QUIZ_FOUND, {
        hasQuiz: true,
        quizId: outcome.quiz.id,
        title: outcome.quiz.title,
        questionsCount: outcome.quiz.questionCount,
        durationMinutes: outcome.quiz.durationMinutes,
      });
    },
  );
}