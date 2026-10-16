import "server-only";

import { isDuplicateKeyError } from "@/core/errors/error.util";
import { runInTransaction } from "@/core/infrastructure/database/transaction";
import { setScheduleTestScore } from "@/features/attendance";
import type { AuthContext } from "@/features/auth/services/guard.service";
import {
  ATTEMPT_STATUS,
  QUIZ_STATUS,
  RADAR_STATUS,
  type RadarStatus,
} from "@/features/cbt/constants/cbt.const";
import {
  closeAttempt,
  deleteAttempt,
  findAttempt,
  findAttemptsOfQuiz,
  type StoredAttempt,
} from "@/features/cbt/repositories/quiz-attempt.repository";
import {
  createResult,
  deleteResult,
  findResult,
  findResultsOfQuiz,
  type ResultScoreRow,
} from "@/features/cbt/repositories/quiz-result.repository";
import { findClassQuizSummaryBySchedule, findQuizById } from "@/features/cbt/repositories/quiz.repository";
import { isAttemptExpired } from "@/features/cbt/services/quiz-attempt-policy.service";
import {
  canEditScheduleContent,
  canReadScheduleContent,
  findScheduleForAttendance,
} from "@/features/schedule";
import {
  decrementTotalExp,
  findActiveStudentsInClass,
  type ClassStudent,
} from "@/features/users";

export interface RadarRow {
  readonly id: string;
  readonly name: string;
  readonly status: RadarStatus;
  readonly score: number | null;
  /** Pelacakan pelanggaran belum ada; selalu 0. */
  readonly violations: number;
}

export type RadarOutcome =
  | { readonly status: "ok"; readonly rows: readonly RadarRow[] }
  | { readonly status: "not_found" | "denied" };

export type ResetOutcome =
  | { readonly status: "reset"; readonly revertedExp: number }
  | { readonly status: "not_found" | "denied" | "no_quiz" | "nothing_to_reset" };

export type ForceSubmitOutcome =
  | { readonly status: "closed" }
  | {
      readonly status:
        | "not_found"
        | "denied"
        | "no_quiz"
        | "no_questions"
        | "not_in_class"
        | "already_submitted";
    };

/** Percobaan yang melewati batas waktu tetapi belum ditutup dianggap SELESAI (skor 0) sampai siswa membukanya lagi. */
export function buildRadarRow(
  student: ClassStudent,
  result: ResultScoreRow | undefined,
  attempt: StoredAttempt | undefined,
  now: Date,
): RadarRow {
  const base = { id: student.id, name: student.name, violations: 0 };

  if (result !== undefined) return { ...base, status: RADAR_STATUS.DONE, score: result.score };
  if (attempt === undefined) return { ...base, status: RADAR_STATUS.NOT_STARTED, score: null };
  if (attempt.status !== ATTEMPT_STATUS.RUNNING) return { ...base, status: RADAR_STATUS.DONE, score: 0 };

  return isAttemptExpired(attempt.expiresAt, now)
    ? { ...base, status: RADAR_STATUS.DONE, score: 0 }
    : { ...base, status: RADAR_STATUS.WORKING, score: null };
}

export async function loadQuizRadar(
  actor: AuthContext,
  scheduleId: string,
  now: Date = new Date(),
): Promise<RadarOutcome> {
  const schedule = await findScheduleForAttendance(scheduleId);
  if (schedule === null) return { status: "not_found" };
  if (!canReadScheduleContent(actor, schedule)) return { status: "denied" };

  const [students, quiz] = await Promise.all([
    findActiveStudentsInClass({ branchCode: schedule.branchCode, studentClass: schedule.targetClass }),
    findClassQuizSummaryBySchedule(scheduleId),
  ]);
  const [results, attempts] =
    quiz === null ? [[], []] : await Promise.all([findResultsOfQuiz(quiz.id), findAttemptsOfQuiz(quiz.id)]);

  const resultByStudent = new Map(results.map((result) => [result.studentId, result] as const));
  const attemptByStudent = new Map(attempts.map((attempt) => [attempt.studentId, attempt] as const));

  return {
    status: "ok",
    rows: students.map((student) =>
      buildRadarRow(student, resultByStudent.get(student.id), attemptByStudent.get(student.id), now),
    ),
  };
}

/**
 * Menghapus hasil DAN percobaan (termasuk yang macet), menarik kembali EXP yang pernah diberikan
 * (dibatasi nol), dan mengosongkan nilai di sesi absensi. Semuanya dalam satu transaksi.
 */
export async function resetQuizForStudent(
  actor: AuthContext,
  scheduleId: string,
  studentId: string,
): Promise<ResetOutcome> {
  const schedule = await findScheduleForAttendance(scheduleId);
  if (schedule === null) return { status: "not_found" };
  if (!canEditScheduleContent(actor, schedule)) return { status: "denied" };

  const quiz = await findClassQuizSummaryBySchedule(scheduleId);
  if (quiz === null) return { status: "no_quiz" };

  const revertedExp = await runInTransaction(async (session) => {
    const removedResult = await deleteResult(quiz.id, studentId, session);
    const wasAttemptRemoved = await deleteAttempt(quiz.id, studentId, session);
    if (removedResult === null && !wasAttemptRemoved) return null;

    const exp = removedResult?.totalExpEarned ?? 0;
    if (exp > 0) await decrementTotalExp(studentId, exp, session);
    await setScheduleTestScore({ scheduleId, studentId, testScore: null, session });

    return exp;
  });

  return revertedExp === null
    ? { status: "nothing_to_reset" }
    : { status: "reset", revertedExp };
}

/** Menutup ujian siswa dengan nilai 0 (status SELESAI, tanpa EXP). Nama siswa dari database, bukan dari klien. */
export async function forceSubmitQuizForStudent(
  actor: AuthContext,
  scheduleId: string,
  studentId: string,
  now: Date = new Date(),
): Promise<ForceSubmitOutcome> {
  const schedule = await findScheduleForAttendance(scheduleId);
  if (schedule === null) return { status: "not_found" };
  if (!canEditScheduleContent(actor, schedule)) return { status: "denied" };

  const students = await findActiveStudentsInClass({
    branchCode: schedule.branchCode,
    studentClass: schedule.targetClass,
  });
  const student = students.find(({ id }) => id === studentId);
  if (student === undefined) return { status: "not_in_class" };

  const summary = await findClassQuizSummaryBySchedule(scheduleId);
  if (summary === null) return { status: "no_quiz" };

  const quiz = await findQuizById(summary.id);
  if (quiz === null || quiz.questions.length === 0) return { status: "no_questions" };
  if ((await findResult(quiz.id, studentId)) !== null) return { status: "already_submitted" };

  const attempt = await findAttempt(quiz.id, studentId);

  try {
    await runInTransaction(async (session) => {
      if (attempt !== null && attempt.status === ATTEMPT_STATUS.RUNNING) {
        await closeAttempt({
          attemptId: attempt.id,
          studentId,
          status: ATTEMPT_STATUS.SUBMITTED,
          submittedAt: now,
          session,
        });
      }

      await createResult(
        {
          quizId: quiz.id,
          studentId,
          studentName: student.name,
          branchCode: schedule.branchCode,
          scheduleId,
          status: QUIZ_STATUS.COMPLETED,
          answers: quiz.questions.map((question) => ({
            questionId: question.id,
            studentAnswers: [""],
            isCorrect: false,
          })),
          totalCorrect: 0,
          totalIncorrect: quiz.questions.length,
          score: 0,
          totalExpEarned: 0,
          questionCount: quiz.questions.length,
          startTime: attempt?.startedAt ?? now,
          endTime: now,
          durationSeconds: 0,
        },
        session,
      );
      await setScheduleTestScore({ scheduleId, studentId, testScore: 0, session });
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) return { status: "already_submitted" };
    throw error;
  }

  return { status: "closed" };
}