"use server";

import {
  ERROR_CODE,
  responseUtil,
  type ApiResponse,
} from "@/core/api/response.util";
import { createLogger } from "@/core/observability/logger";
import { authorizeTeacher } from "@/features/auth/services/guard.service";
import { CBT_MESSAGE } from "@/features/cbt/constants/cbt-message.const";
import type { RadarStatus } from "@/features/cbt/constants/cbt.const";
import { scheduleIdSchema, studentIdSchema } from "@/features/cbt/schemas/quiz-attempt.schema";
import {
  forceSubmitQuizForStudent,
  loadQuizRadar,
  resetQuizForStudent,
} from "@/features/cbt/services/quiz-monitoring.service";
import {
  buildInvalidIdResponse,
  denyCbtAccess,
  refreshTeacherCbtViews,
  runCbtTask,
} from "./cbt-action-support";

const logger = createLogger("quiz-monitoring.action");

export interface RadarCBTItemDTO {
  readonly id: string;
  readonly name: string;
  readonly status: RadarStatus;
  readonly score: number | null;
  readonly violations: number;
}

export async function getLiveQuizStatus(
  scheduleId: string,
): Promise<ApiResponse<RadarCBTItemDTO[] | null>> {
  const actor = await authorizeTeacher();
  if (!actor) return denyCbtAccess();

  const parsedId = scheduleIdSchema.safeParse(scheduleId);
  if (!parsedId.success) return buildInvalidIdResponse();

  return runCbtTask(
    "load the quiz radar",
    actor.userId,
    CBT_MESSAGE.RADAR_FAILED,
    async (): Promise<ApiResponse<RadarCBTItemDTO[] | null>> => {
      const outcome = await loadQuizRadar(actor, parsedId.data);

      if (outcome.status === "not_found") return responseUtil.error(CBT_MESSAGE.SCHEDULE_NOT_FOUND);
      if (outcome.status === "denied") {
        return responseUtil.error(CBT_MESSAGE.SCHEDULE_DENIED, null, ERROR_CODE.FORBIDDEN);
      }

      return responseUtil.success(CBT_MESSAGE.RADAR_LOADED, [...outcome.rows]);
    },
  );
}

export async function resetStudentQuiz(
  scheduleId: string,
  studentId: string,
): Promise<ApiResponse<null>> {
  const actor = await authorizeTeacher();
  if (!actor) return denyCbtAccess();

  const parsedScheduleId = scheduleIdSchema.safeParse(scheduleId);
  const parsedStudentId = studentIdSchema.safeParse(studentId);
  if (!parsedScheduleId.success || !parsedStudentId.success) return buildInvalidIdResponse();

  return runCbtTask(
    "reset a student quiz",
    actor.userId,
    CBT_MESSAGE.RESET_FAILED,
    async (): Promise<ApiResponse<null>> => {
      const outcome = await resetQuizForStudent(actor, parsedScheduleId.data, parsedStudentId.data);

      switch (outcome.status) {
        case "not_found":
          return responseUtil.error(CBT_MESSAGE.SCHEDULE_NOT_FOUND);
        case "denied":
          logger.warn("Quiz reset denied.", { actorId: actor.userId, scheduleId: parsedScheduleId.data });
          return responseUtil.error(CBT_MESSAGE.SCHEDULE_DENIED, null, ERROR_CODE.FORBIDDEN);
        case "no_quiz":
          return responseUtil.error(CBT_MESSAGE.NO_QUIZ_ON_SCHEDULE);
        case "nothing_to_reset":
          return responseUtil.error(CBT_MESSAGE.RESET_NOTHING);
        case "reset":
          logger.info("Quiz reset for a student.", {
            actorId: actor.userId,
            scheduleId: parsedScheduleId.data,
            studentId: parsedStudentId.data,
            revertedExp: outcome.revertedExp,
          });
          refreshTeacherCbtViews();
          return responseUtil.success(CBT_MESSAGE.RESET_DONE(outcome.revertedExp));
      }
    },
  );
}

/** `studentName` dipertahankan agar UI tidak berubah tetapi DIABAIKAN: nama diambil dari database. */
export async function forceSubmitStudentQuiz(
  scheduleId: string,
  studentId: string,
  _ignoredStudentName?: string,
): Promise<ApiResponse<null>> {
  const actor = await authorizeTeacher();
  if (!actor) return denyCbtAccess();

  const parsedScheduleId = scheduleIdSchema.safeParse(scheduleId);
  const parsedStudentId = studentIdSchema.safeParse(studentId);
  if (!parsedScheduleId.success || !parsedStudentId.success) return buildInvalidIdResponse();

  return runCbtTask(
    "force submit a student quiz",
    actor.userId,
    CBT_MESSAGE.FORCE_SUBMIT_FAILED,
    async (): Promise<ApiResponse<null>> => {
      const outcome = await forceSubmitQuizForStudent(actor, parsedScheduleId.data, parsedStudentId.data);

      switch (outcome.status) {
        case "not_found":
          return responseUtil.error(CBT_MESSAGE.SCHEDULE_NOT_FOUND);
        case "denied":
          logger.warn("Quiz force submit denied.", { actorId: actor.userId, scheduleId: parsedScheduleId.data });
          return responseUtil.error(CBT_MESSAGE.SCHEDULE_DENIED, null, ERROR_CODE.FORBIDDEN);
        case "no_quiz":
        case "no_questions":
          return responseUtil.error(CBT_MESSAGE.NO_QUIZ_ON_SCHEDULE);
        case "not_in_class":
          return responseUtil.error(CBT_MESSAGE.STUDENT_NOT_IN_CLASS, null, ERROR_CODE.FORBIDDEN);
        case "already_submitted":
          return responseUtil.error(CBT_MESSAGE.ALREADY_SUBMITTED, null, ERROR_CODE.DUPLICATE);
        case "closed":
          logger.info("Quiz force submitted.", {
            actorId: actor.userId,
            scheduleId: parsedScheduleId.data,
            studentId: parsedStudentId.data,
          });
          refreshTeacherCbtViews();
          return responseUtil.success(CBT_MESSAGE.FORCE_SUBMITTED);
      }
    },
  );
}