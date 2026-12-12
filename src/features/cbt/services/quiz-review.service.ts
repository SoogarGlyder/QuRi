import "server-only";

import type { AuthContext } from "@/features/auth/services/guard.service";
import { CBT_LIMIT } from "@/features/cbt/constants/cbt-limit.const";
import { QUIZ_CATEGORY, QUIZ_STATUS } from "@/features/cbt/constants/cbt.const";
import {
  findClassQuizSummaryBySchedule,
  findQuizById,
  findQuizSummaryById,
  type QuizSummary,
} from "@/features/cbt/repositories/quiz.repository";
import { findResult, findStudentHistory } from "@/features/cbt/repositories/quiz-result.repository";
import { decideQuizVisibility } from "@/features/cbt/services/quiz-access-policy.service";
import { loadClassScheduleContext } from "@/features/cbt/services/quiz-schedule-context.service";
import type { StoredQuestion } from "@/features/cbt/types/cbt.type";
import { findScheduleSummaries } from "@/features/schedule";
import { findStudentProfileById } from "@/features/users";

export type QuizAvailability =
  | { readonly isAvailable: false }
  | {
      readonly isAvailable: true;
      readonly quizId: string;
      readonly title: string;
      readonly questionCount: number;
      readonly durationMinutes: number;
      readonly hasSubmitted: boolean;
      readonly score: number | null;
    };

export interface ExplanationEntry {
  readonly question: StoredQuestion;
  /** Jawaban siswa untuk soal ini (urutan sama dengan yang dilihat siswa saat mengerjakan). */
  readonly studentAnswers: readonly string[];
  readonly isCorrect: boolean;
}

export type ExplanationOutcome =
  | { readonly status: "ok"; readonly entries: readonly ExplanationEntry[] }
  | { readonly status: "denied" | "quiz_missing" };

export interface HistoryItem {
  readonly id: string;
  readonly quizId: string;
  readonly scheduleId: string | null;
  readonly subjectName: string | null;
  readonly chapter: string | null;
  readonly date: Date;
  readonly score: number;
  readonly questionCount: number;
}

const UNAVAILABLE: QuizAvailability = { isAvailable: false };

/** Hanya kuis yang relevan bagi siswa itu (cabang, kelas, target). Tidak membocorkan judul atau id kuis lain. */
async function buildAvailability(
  student: AuthContext,
  summary: QuizSummary | null,
): Promise<QuizAvailability> {
  if (summary === null || !summary.isActive || summary.questionCount === 0) return UNAVAILABLE;

  const profile = await findStudentProfileById(student.userId);
  if (profile === null) return UNAVAILABLE;

  const scheduleContext =
    summary.category === QUIZ_CATEGORY.CLASS ? await loadClassScheduleContext(summary.scheduleId) : null;
  const visibility = decideQuizVisibility(
    summary,
    { userId: student.userId, branchCode: student.branchCode, studentClass: profile.studentClass },
    scheduleContext,
  );
  if (!visibility.ok) return UNAVAILABLE;

  const result = await findResult(summary.id, student.userId);

  return {
    isAvailable: true,
    quizId: summary.id,
    title: summary.title,
    questionCount: summary.questionCount,
    durationMinutes: summary.durationMinutes || CBT_LIMIT.DEFAULT_DURATION_MINUTES,
    hasSubmitted: result !== null,
    score: result?.score ?? null,
  };
}

export async function loadQuizAvailability(
  student: AuthContext,
  quizId: string,
): Promise<QuizAvailability> {
  return buildAvailability(student, await findQuizSummaryById(quizId));
}

export async function loadQuizAvailabilityBySchedule(
  student: AuthContext,
  scheduleId: string,
): Promise<QuizAvailability> {
  return buildAvailability(student, await findClassQuizSummaryBySchedule(scheduleId));
}

/**
 * Pembahasan hanya setelah siswa MENGUMPULKAN (status SELESAI), bukan saat kehabisan waktu,
 * supaya kunci tidak bocor ke teman sekelas yang masih mengerjakan. Dipetakan per `questionId`,
 * jadi tahan terhadap urutan acak dan hasil lama yang tidak lengkap.
 */
export async function loadQuizExplanation(
  student: AuthContext,
  quizId: string,
): Promise<ExplanationOutcome> {
  const result = await findResult(quizId, student.userId);
  if (result === null || result.status !== QUIZ_STATUS.COMPLETED) return { status: "denied" };

  const quiz = await findQuizById(quizId);
  if (quiz === null) return { status: "quiz_missing" };

  const questionById = new Map(quiz.questions.map((question) => [question.id, question] as const));
  const entries = result.answers.flatMap((answer) => {
    const question = questionById.get(answer.questionId);

    return question === undefined
      ? []
      : [{ question, studentAnswers: answer.studentAnswers, isCorrect: answer.isCorrect }];
  });

  return { status: "ok", entries };
}

export async function loadQuizHistory(student: AuthContext): Promise<readonly HistoryItem[]> {
  const rows = await findStudentHistory(student.userId, CBT_LIMIT.HISTORY_LIMIT);
  const schedules = await findScheduleSummaries(
    rows.flatMap((row) => (row.scheduleId === null ? [] : [row.scheduleId])),
  );

  return rows.map((row) => {
    const schedule = row.scheduleId === null ? undefined : schedules.get(row.scheduleId);

    return {
      id: row.id,
      quizId: row.quizId,
      scheduleId: row.scheduleId,
      subjectName: schedule?.subjectName ?? null,
      chapter: schedule?.chapter ?? null,
      date: schedule?.date ?? row.createdAt,
      score: row.score,
      questionCount: row.questionCount,
    };
  });
}
