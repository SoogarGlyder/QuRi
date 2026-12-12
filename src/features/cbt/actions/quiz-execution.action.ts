"use server";

import {
  ERROR_CODE,
  responseUtil,
  type ApiResponse,
} from "@/core/api/response.util";
import { createLogger } from "@/core/observability/logger";
import { authorizeStudent } from "@/features/auth/services/guard.service";
import {
  CBT_MESSAGE,
  QUIZ_ACCESS_DENIAL_MESSAGE,
} from "@/features/cbt/constants/cbt-message.const";
import {
  quizIdSchema,
  scheduleIdSchema,
  submittedAnswersSchema,
} from "@/features/cbt/schemas/quiz-attempt.schema";
import {
  startQuizAttempt,
  submitQuizAttempt,
  type ServedQuestion,
} from "@/features/cbt/services/quiz-attempt.service";
import {
  loadQuizAvailability,
  loadQuizAvailabilityBySchedule,
  loadQuizExplanation,
  loadQuizHistory,
  type QuizAvailability,
} from "@/features/cbt/services/quiz-review.service";
import {
  buildInvalidIdResponse,
  buildValidationResponse,
  denyCbtAccess,
  refreshStudentCbtViews,
  runCbtTask,
} from "./cbt-action-support";

const logger = createLogger("quiz-execution.action");

export interface QuizQuestionItemDTO {
  readonly _id: string;
  readonly questionText: string;
  readonly imageUrl?: string | null;
  readonly options: readonly { readonly label?: string; readonly text?: string; readonly imageUrl?: string }[];
  readonly questionType: string;
  readonly expWeight?: number;
}

export interface QuizQuestionsDTO {
  readonly _id: string;
  readonly title?: string;
  readonly quizCategory?: string;
  readonly durationMinutes: number;
  readonly questionsCount: number;
  readonly questions: readonly QuizQuestionItemDTO[];
  /** Sisa waktu menurut server. Timer klien WAJIB memakai ini, bukan `durationMinutes`. */
  readonly remainingSeconds: number;
  readonly startedAt: string;
}

export interface QuizAvailabilityDTO {
  readonly isAvailable: boolean;
  readonly quizId?: string;
  readonly title?: string;
  readonly questionsCount?: number;
  readonly duration?: number;
  readonly hasSubmitted?: boolean;
  readonly score?: number | null;
}

export interface ExplanationQuestionItemDTO extends QuizQuestionItemDTO {
  readonly correctAnswers?: string | readonly string[];
  readonly explanation?: string;
  readonly isCorrect?: boolean;
}

export interface QuizExplanationDTO {
  readonly questions: readonly ExplanationQuestionItemDTO[];
  readonly studentAnswers: readonly (string | readonly string[])[];
}

export interface QuizHistoryDTO {
  readonly _id: string;
  readonly quizId: string;
  readonly scheduleId: string;
  readonly subjectName: string;
  readonly chapter: string;
  readonly date: string;
  readonly score: number;
  readonly questionsCount: number;
}

const HISTORY_FALLBACK = { SCHEDULE_ID: "-", SUBJECT: "Kuis CBT", CHAPTER: "Ujian" } as const;

function toQuestionDto(question: ServedQuestion): QuizQuestionItemDTO {
  return {
    _id: question.id,
    questionText: question.questionText,
    imageUrl: question.imageUrl,
    options: question.options,
    questionType: question.questionType,
    expWeight: question.expWeight,
  };
}

function toAvailabilityDto(availability: QuizAvailability): QuizAvailabilityDTO {
  return availability.isAvailable
    ? {
        isAvailable: true,
        quizId: availability.quizId,
        title: availability.title,
        questionsCount: availability.questionCount,
        duration: availability.durationMinutes,
        hasSubmitted: availability.hasSubmitted,
        score: availability.score,
      }
    : { isAvailable: false };
}

/** Memulai atau melanjutkan percobaan. Waktu mulai dan batas akhir dicatat server. */
export async function getQuizQuestions(quizId: string): Promise<ApiResponse<QuizQuestionsDTO | null>> {
  const student = await authorizeStudent();
  if (!student) return denyCbtAccess();

  const parsedId = quizIdSchema.safeParse(quizId);
  if (!parsedId.success) return buildInvalidIdResponse();

  return runCbtTask(
    "start a quiz attempt",
    student.userId,
    CBT_MESSAGE.QUESTIONS_LOAD_FAILED,
    async (): Promise<ApiResponse<QuizQuestionsDTO | null>> => {
      const outcome = await startQuizAttempt(student, parsedId.data);

      switch (outcome.status) {
        case "not_found":
          return responseUtil.error(CBT_MESSAGE.QUIZ_NOT_FOUND);
        case "no_questions":
          return responseUtil.error(CBT_MESSAGE.QUIZ_NO_QUESTIONS);
        case "already_submitted":
          return responseUtil.error(CBT_MESSAGE.ALREADY_SUBMITTED, null, ERROR_CODE.DUPLICATE);
        case "time_over":
          refreshStudentCbtViews();
          return responseUtil.error(CBT_MESSAGE.TIMED_OUT, null, ERROR_CODE.TIMED_OUT);
        case "denied":
          logger.warn("Quiz access denied.", {
            studentId: student.userId,
            quizId: parsedId.data,
            reason: outcome.reason,
          });
          return responseUtil.error(QUIZ_ACCESS_DENIAL_MESSAGE[outcome.reason], null, ERROR_CODE.FORBIDDEN);
        case "started":
          return responseUtil.success(CBT_MESSAGE.QUESTIONS_LOADED, {
            _id: outcome.quiz.quizId,
            title: outcome.quiz.title,
            quizCategory: outcome.quiz.category,
            durationMinutes: outcome.quiz.durationMinutes,
            questionsCount: outcome.quiz.questions.length,
            questions: outcome.quiz.questions.map(toQuestionDto),
            remainingSeconds: outcome.quiz.remainingSeconds,
            startedAt: outcome.quiz.startedAt.toISOString(),
          });
      }
    },
  );
}

/**
 * `studentAnswers`: satu entri per soal MENURUT URUTAN soal yang diterima dari `getQuizQuestions`.
 * Entri bisa berupa teks, array teks (pilihan ganda kompleks), atau null (tidak dijawab).
 */
export async function submitQuiz(
  quizId: string,
  studentAnswers: unknown,
): Promise<ApiResponse<{ score: number; exp: number } | null>> {
  const student = await authorizeStudent();
  if (!student) return denyCbtAccess();

  const parsedId = quizIdSchema.safeParse(quizId);
  if (!parsedId.success) return buildInvalidIdResponse();

  const parsedAnswers = submittedAnswersSchema.safeParse(studentAnswers);
  if (!parsedAnswers.success) return buildValidationResponse(parsedAnswers.error);

  return runCbtTask(
    "submit a quiz",
    student.userId,
    CBT_MESSAGE.SUBMIT_FAILED,
    async (): Promise<ApiResponse<{ score: number; exp: number } | null>> => {
      const outcome = await submitQuizAttempt(student, parsedId.data, parsedAnswers.data);

      switch (outcome.status) {
        case "not_found":
          return responseUtil.error(CBT_MESSAGE.QUIZ_NOT_FOUND);
        case "no_attempt":
          return responseUtil.error(CBT_MESSAGE.NO_ATTEMPT, null, ERROR_CODE.FORBIDDEN);
        case "already_submitted":
          return responseUtil.error(CBT_MESSAGE.ALREADY_SUBMITTED, null, ERROR_CODE.DUPLICATE);
        case "timed_out":
          logger.warn("Quiz submission rejected: time is over.", {
            studentId: student.userId,
            quizId: parsedId.data,
          });
          refreshStudentCbtViews();
          return responseUtil.error(CBT_MESSAGE.TIMED_OUT, null, ERROR_CODE.TIMED_OUT);
        case "submitted":
          logger.info("Quiz submitted.", {
            studentId: student.userId,
            quizId: parsedId.data,
            score: outcome.score,
            exp: outcome.exp,
          });
          refreshStudentCbtViews();
          return responseUtil.success(CBT_MESSAGE.SUBMITTED, { score: outcome.score, exp: outcome.exp });
      }
    },
  );
}

export async function checkQuizAvailability(
  quizId: string,
): Promise<ApiResponse<QuizAvailabilityDTO | null>> {
  const student = await authorizeStudent();
  if (!student) return denyCbtAccess();

  const parsedId = quizIdSchema.safeParse(quizId);
  if (!parsedId.success) return buildInvalidIdResponse();

  return runCbtTask(
    "check quiz availability",
    student.userId,
    CBT_MESSAGE.AVAILABILITY_FAILED,
    async (): Promise<ApiResponse<QuizAvailabilityDTO | null>> => {
      const dto = toAvailabilityDto(await loadQuizAvailability(student, parsedId.data));

      return responseUtil.success(dto.isAvailable ? CBT_MESSAGE.AVAILABLE : CBT_MESSAGE.NOT_AVAILABLE, dto);
    },
  );
}

export async function getDailyQuizBySchedule(
  scheduleId: string,
): Promise<ApiResponse<QuizAvailabilityDTO | null>> {
  const student = await authorizeStudent();
  if (!student) return denyCbtAccess();

  const parsedId = scheduleIdSchema.safeParse(scheduleId);
  if (!parsedId.success) return buildInvalidIdResponse();

  return runCbtTask(
    "find the quiz of a schedule",
    student.userId,
    CBT_MESSAGE.AVAILABILITY_FAILED,
    async (): Promise<ApiResponse<QuizAvailabilityDTO | null>> => {
      const dto = toAvailabilityDto(await loadQuizAvailabilityBySchedule(student, parsedId.data));

      return responseUtil.success(dto.isAvailable ? CBT_MESSAGE.AVAILABLE : CBT_MESSAGE.NOT_AVAILABLE, dto);
    },
  );
}

export async function getQuizExplanation(
  quizId: string,
): Promise<ApiResponse<QuizExplanationDTO | null>> {
  const student = await authorizeStudent();
  if (!student) return denyCbtAccess();

  const parsedId = quizIdSchema.safeParse(quizId);
  if (!parsedId.success) return buildInvalidIdResponse();

  return runCbtTask(
    "load a quiz explanation",
    student.userId,
    CBT_MESSAGE.EXPLANATION_FAILED,
    async (): Promise<ApiResponse<QuizExplanationDTO | null>> => {
      const outcome = await loadQuizExplanation(student, parsedId.data);

      if (outcome.status === "denied") {
        return responseUtil.error(CBT_MESSAGE.EXPLANATION_DENIED, null, ERROR_CODE.FORBIDDEN);
      }
      if (outcome.status === "quiz_missing") return responseUtil.error("Soal asli telah dihapus.");

      return responseUtil.success(CBT_MESSAGE.EXPLANATION_LOADED, {
        questions: outcome.entries.map(({ question, isCorrect }) => ({
          ...toQuestionDto({
            id: question.id,
            questionType: question.questionType,
            questionText: question.questionText,
            imageUrl: question.imageUrl,
            options: question.options,
            expWeight: question.expWeight,
          }),
          correctAnswers: question.correctAnswers,
          explanation: question.explanation ?? undefined,
          isCorrect,
        })),
        studentAnswers: outcome.entries.map(({ studentAnswers }) =>
          studentAnswers.length > 1 ? studentAnswers : (studentAnswers[0] ?? ""),
        ),
      });
    },
  );
}

export async function getStudentQuizHistory(): Promise<ApiResponse<QuizHistoryDTO[] | null>> {
  const student = await authorizeStudent();
  if (!student) return denyCbtAccess();

  return runCbtTask(
    "load the quiz history",
    student.userId,
    CBT_MESSAGE.HISTORY_FAILED,
    async (): Promise<ApiResponse<QuizHistoryDTO[] | null>> => {
      const items = await loadQuizHistory(student);

      return responseUtil.success(
        CBT_MESSAGE.HISTORY_LOADED,
        items.map((item) => ({
          _id: item.id,
          quizId: item.quizId,
          scheduleId: item.scheduleId ?? HISTORY_FALLBACK.SCHEDULE_ID,
          subjectName: item.subjectName ?? HISTORY_FALLBACK.SUBJECT,
          chapter: item.chapter ?? HISTORY_FALLBACK.CHAPTER,
          date: item.date.toISOString(),
          score: item.score,
          questionsCount: item.questionCount,
        })),
      );
    },
  );
}
