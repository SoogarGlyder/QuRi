import "server-only";
import { randomInt } from "node:crypto";

import { isDuplicateKeyError } from "@/core/errors/error.util";
import { runInTransaction } from "@/core/infrastructure/database/transaction";
import { hasPresentSession } from "@/features/attendance";
import type { AuthContext } from "@/features/auth/services/guard.service";
import { ATTEMPT_STATUS, QUIZ_CATEGORY, QUIZ_STATUS } from "@/features/cbt/constants/cbt.const";
import {
  closeAttempt,
  createAttempt,
  findAttempt,
  type StoredAttempt,
} from "@/features/cbt/repositories/quiz-attempt.repository";
import { createResult, findResult } from "@/features/cbt/repositories/quiz-result.repository";
import { findQuizById, type StoredQuiz } from "@/features/cbt/repositories/quiz.repository";
import {
  decideQuizStart,
  type QuizAccessDenial,
  type QuizViewer,
} from "@/features/cbt/services/quiz-access-policy.service";
import {
  calculateExpiresAt,
  calculateRemainingSeconds,
  decideSubmissionTiming,
  isAttemptExpired,
  orderQuestionIds,
} from "@/features/cbt/services/quiz-attempt-policy.service";
import { gradeQuiz, type GradableQuestion } from "@/features/cbt/services/quiz-grading.service";
import { loadClassScheduleContext } from "@/features/cbt/services/quiz-schedule-context.service";
import type { StoredQuestion } from "@/features/cbt/types/cbt.type";
import { findStudentProfileById, incrementTotalExp } from "@/features/users";
import { timeUtil } from "@/shared/utils/time.util";

/** Soal yang dikirim ke siswa: daftar putih eksplisit, TANPA kunci jawaban dan pembahasan. */
export interface ServedQuestion {
  readonly id: string;
  readonly questionType: StoredQuestion["questionType"];
  readonly questionText: string;
  readonly imageUrl: string | null;
  readonly options: StoredQuestion["options"];
  readonly expWeight: number;
}

export interface StartedQuiz {
  readonly quizId: string;
  readonly title: string;
  readonly category: StoredQuiz["category"];
  readonly durationMinutes: number;
  readonly questions: readonly ServedQuestion[];
  readonly startedAt: Date;
  readonly remainingSeconds: number;
}

export type StartAttemptOutcome =
  | { readonly status: "started"; readonly quiz: StartedQuiz }
  | { readonly status: "not_found" | "no_questions" | "already_submitted" | "time_over" }
  | { readonly status: "denied"; readonly reason: QuizAccessDenial };

export type SubmitAttemptOutcome =
  | { readonly status: "submitted"; readonly score: number; readonly exp: number }
  | { readonly status: "timed_out" | "no_attempt" | "already_submitted" | "not_found" };

type AttemptResolution =
  | { readonly kind: "running"; readonly attempt: StoredAttempt }
  | { readonly kind: "expired"; readonly attempt: StoredAttempt }
  | { readonly kind: "closed" };

interface StudentIdentity {
  readonly userId: string;
  readonly branchCode: string;
  readonly name: string;
}

function toServedQuestion(question: StoredQuestion): ServedQuestion {
  return {
    id: question.id,
    questionType: question.questionType,
    questionText: question.questionText,
    imageUrl: question.imageUrl,
    options: question.options,
    expWeight: question.expWeight,
  };
}

function toGradableQuestion(question: StoredQuestion): GradableQuestion {
  return {
    id: question.id,
    questionType: question.questionType,
    expWeight: question.expWeight,
    correctAnswers: question.correctAnswers,
  };
}

/** Soal menurut urutan yang dilayani ke siswa ini. Soal yang sudah tidak ada dilewati. */
function arrangeQuestions(
  quiz: StoredQuiz,
  questionOrder: readonly string[],
): readonly StoredQuestion[] {
  const questionById = new Map(quiz.questions.map((question) => [question.id, question] as const));

  return questionOrder.flatMap((id) => {
    const question = questionById.get(id);
    return question === undefined ? [] : [question];
  });
}

function classifyAttempt(attempt: StoredAttempt, now: Date): AttemptResolution {
  if (attempt.status !== ATTEMPT_STATUS.RUNNING) return { kind: "closed" };

  return isAttemptExpired(attempt.expiresAt, now)
    ? { kind: "expired", attempt }
    : { kind: "running", attempt };
}

async function resolveAttempt(
  student: StudentIdentity,
  quiz: StoredQuiz,
  now: Date,
): Promise<AttemptResolution> {
  const existing = await findAttempt(quiz.id, student.userId);
  if (existing !== null) return classifyAttempt(existing, now);

  const creation = await createAttempt({
    quizId: quiz.id,
    studentId: student.userId,
    branchCode: student.branchCode,
    scheduleId: quiz.scheduleId,
    startedAt: now,
    expiresAt: calculateExpiresAt(now, quiz.durationMinutes),
    questionOrder: orderQuestionIds(
      quiz.questions.map(({ id }) => id),
      quiz.randomizeQuestions,
      (minInclusive, maxExclusive) => randomInt(minInclusive, maxExclusive),
    ),
  });
  if (creation.status === "created") return { kind: "running", attempt: creation.attempt };

  // Dua permintaan bersamaan: yang kalah memakai percobaan milik pemenang.
  const raceWinner = await findAttempt(quiz.id, student.userId);

  return raceWinner === null ? { kind: "closed" } : classifyAttempt(raceWinner, now);
}

/** Waktu habis: percobaan ditutup dan hasil dicatat TIMEOUT (skor 0, tanpa EXP). Aman dipanggil berulang. */
async function finalizeTimeout(
  student: StudentIdentity,
  quiz: StoredQuiz,
  attempt: StoredAttempt,
  now: Date,
): Promise<void> {
  try {
    await runInTransaction(async (session) => {
      const wasClosed = await closeAttempt({
        attemptId: attempt.id,
        studentId: student.userId,
        status: ATTEMPT_STATUS.EXPIRED,
        submittedAt: now,
        session,
      });
      if (!wasClosed) return;

      await createResult(
        {
          quizId: quiz.id,
          studentId: student.userId,
          studentName: student.name,
          branchCode: student.branchCode,
          scheduleId: quiz.category === QUIZ_CATEGORY.CLASS ? quiz.scheduleId : null,
          status: QUIZ_STATUS.TIMEOUT,
          answers: [],
          totalCorrect: 0,
          totalIncorrect: attempt.questionOrder.length,
          score: 0,
          totalExpEarned: 0,
          questionCount: attempt.questionOrder.length,
          startTime: attempt.startedAt,
          endTime: now,
          durationSeconds: Math.floor((now.getTime() - attempt.startedAt.getTime()) / 1_000),
        },
        session,
      );
    });
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;
  }
}

/** Memulai atau melanjutkan percobaan. Waktu mulai dan batas akhir ditentukan SERVER. */
export async function startQuizAttempt(
  student: AuthContext,
  quizId: string,
  now: Date = new Date(),
): Promise<StartAttemptOutcome> {
  const quiz = await findQuizById(quizId);
  if (quiz === null) return { status: "not_found" };
  if (quiz.questions.length === 0) return { status: "no_questions" };

  const profile = await findStudentProfileById(student.userId);
  if (profile === null) return { status: "not_found" };

  if ((await findResult(quiz.id, student.userId)) !== null) return { status: "already_submitted" };

  const viewer: QuizViewer = {
    userId: student.userId,
    branchCode: student.branchCode,
    studentClass: profile.studentClass,
  };
  const isClassQuiz = quiz.category === QUIZ_CATEGORY.CLASS && quiz.scheduleId !== null;
  const access = decideQuizStart(
    quiz,
    viewer,
    await loadClassScheduleContext(quiz.scheduleId),
    {
      hasPresentSession:
        isClassQuiz && quiz.scheduleId !== null
          ? await hasPresentSession(student.userId, quiz.scheduleId)
          : false,
      todayKey: timeUtil.getJakartaDateString(now),
    },
  );
  if (!access.ok) return { status: "denied", reason: access.reason };

  const identity: StudentIdentity = {
    userId: student.userId,
    branchCode: student.branchCode,
    name: profile.name,
  };
  const resolution = await resolveAttempt(identity, quiz, now);

  if (resolution.kind === "closed") return { status: "already_submitted" };
  if (resolution.kind === "expired") {
    await finalizeTimeout(identity, quiz, resolution.attempt, now);
    return { status: "time_over" };
  }

  const { attempt } = resolution;

  return {
    status: "started",
    quiz: {
      quizId: quiz.id,
      title: quiz.title,
      category: quiz.category,
      durationMinutes: quiz.durationMinutes,
      questions: arrangeQuestions(quiz, attempt.questionOrder).map(toServedQuestion),
      startedAt: attempt.startedAt,
      remainingSeconds: calculateRemainingSeconds(attempt.expiresAt, now),
    },
  };
}

/**
 * Pengumpulan hanya sah untuk percobaan yang berjalan. Penilaian atas SELURUH soal menurut urutan
 * yang dilayani. Penutupan percobaan adalah gerbang atomik: hanya pemenangnya yang menerima EXP.
 */
export async function submitQuizAttempt(
  student: AuthContext,
  quizId: string,
  answers: readonly (readonly string[])[],
  now: Date = new Date(),
): Promise<SubmitAttemptOutcome> {
  const attempt = await findAttempt(quizId, student.userId);
  if (attempt === null) return { status: "no_attempt" };
  if (attempt.status !== ATTEMPT_STATUS.RUNNING) return { status: "already_submitted" };

  const quiz = await findQuizById(quizId);
  const profile = await findStudentProfileById(student.userId);
  if (quiz === null || profile === null) return { status: "not_found" };

  const identity: StudentIdentity = {
    userId: student.userId,
    branchCode: student.branchCode,
    name: profile.name,
  };

  if (decideSubmissionTiming(attempt.expiresAt, now) === "expired") {
    await finalizeTimeout(identity, quiz, attempt, now);
    return { status: "timed_out" };
  }

  const arranged = arrangeQuestions(quiz, attempt.questionOrder);
  const grading = gradeQuiz(arranged.map(toGradableQuestion), answers);

  try {
    const wasSubmitted = await runInTransaction(async (session) => {
      const wasClosed = await closeAttempt({
        attemptId: attempt.id,
        studentId: student.userId,
        status: ATTEMPT_STATUS.SUBMITTED,
        submittedAt: now,
        session,
      });
      if (!wasClosed) return false;

      await createResult(
        {
          quizId: quiz.id,
          studentId: student.userId,
          studentName: identity.name,
          branchCode: student.branchCode,
          scheduleId: quiz.category === QUIZ_CATEGORY.CLASS ? quiz.scheduleId : null,
          status: QUIZ_STATUS.COMPLETED,
          answers: grading.verdicts,
          totalCorrect: grading.correctCount,
          totalIncorrect: grading.incorrectCount,
          score: grading.score,
          totalExpEarned: grading.earnedExp,
          questionCount: arranged.length,
          startTime: attempt.startedAt,
          endTime: now,
          durationSeconds: Math.floor((now.getTime() - attempt.startedAt.getTime()) / 1_000),
        },
        session,
      );
      if (grading.earnedExp > 0) await incrementTotalExp(student.userId, grading.earnedExp, session);

      return true;
    });

    return wasSubmitted
      ? { status: "submitted", score: grading.score, exp: grading.earnedExp }
      : { status: "already_submitted" };
  } catch (error) {
    if (isDuplicateKeyError(error)) return { status: "already_submitted" };
    throw error;
  }
}