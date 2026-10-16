import "server-only";

import { CBT_LIMIT } from "@/features/cbt/constants/cbt-limit.const";
import { QUIZ_TARGET_TYPE } from "@/features/cbt/constants/cbt.const";
import { findBankById, type StoredBank } from "@/features/cbt/repositories/question-bank.repository";
import { countAttemptsOfQuiz } from "@/features/cbt/repositories/quiz-attempt.repository";
import { countResultsOfQuiz } from "@/features/cbt/repositories/quiz-result.repository";
import {
  createIndependentQuiz,
  deleteClassQuiz,
  findClassQuizSummaryBySchedule,
  upsertClassQuiz,
  type QuizSummary,
} from "@/features/cbt/repositories/quiz.repository";
import type {
  ApplyClassQuizInput,
  DistributeQuizInput,
} from "@/features/cbt/schemas/quiz-assignment.schema";
import { buildCreatorDisplayName } from "@/features/cbt/services/creator-name.service";
import { canUseBank } from "@/features/cbt/services/question-bank-policy.service";
import { buildBranchFilter } from "@/features/auth/services/access-policy.service";
import type { AuthContext } from "@/features/auth/services/guard.service";
import {
  canEditScheduleContent,
  canReadScheduleContent,
  findScheduleForAttendance,
  type AttendanceSchedule,
} from "@/features/schedule";
import { findActiveStudentIdsInScope, findUserNameById } from "@/features/users";
import { timeUtil } from "@/shared/utils/time.util";

const FALLBACK_CREATOR_NAME = "Pengajar";

type BankFailure = "bank_not_found" | "bank_denied" | "bank_empty";
type ScheduleFailure = "schedule_not_found" | "schedule_denied";

export type ApplyClassQuizOutcome =
  | {
      readonly status: "applied";
      readonly quizId: string;
      readonly isReplacement: boolean;
      readonly branchCode: string;
    }
  | { readonly status: ScheduleFailure | BankFailure | "schedule_past" | "already_started" };

export type DistributeQuizOutcome =
  | { readonly status: "distributed"; readonly quizId: string }
  | { readonly status: BankFailure }
  | { readonly status: "unknown_students"; readonly missingCount: number };

export type RemoveClassQuizOutcome =
  | { readonly status: "removed" }
  | { readonly status: ScheduleFailure | "no_quiz" | "already_started" };

export type ScheduleQuizStatusOutcome =
  | { readonly status: "ok"; readonly quiz: QuizSummary | null }
  | { readonly status: ScheduleFailure };

type BankResolution =
  | { readonly kind: "ready"; readonly bank: StoredBank }
  | { readonly kind: "failed"; readonly failure: BankFailure };

async function resolveUsableBank(actor: AuthContext, bankId: string): Promise<BankResolution> {
  const bank = await findBankById(bankId);
  if (bank === null) return { kind: "failed", failure: "bank_not_found" };
  if (!canUseBank(actor, bank)) return { kind: "failed", failure: "bank_denied" };
  if (bank.questions.length === 0) return { kind: "failed", failure: "bank_empty" };

  return { kind: "ready", bank };
}

async function hasQuizStarted(quizId: string): Promise<boolean> {
  const [attemptCount, resultCount] = await Promise.all([
    countAttemptsOfQuiz(quizId),
    countResultsOfQuiz(quizId),
  ]);

  return attemptCount + resultCount > 0;
}

async function loadEditableSchedule(
  actor: AuthContext,
  scheduleId: string,
): Promise<{ readonly schedule: AttendanceSchedule } | { readonly failure: ScheduleFailure }> {
  const schedule = await findScheduleForAttendance(scheduleId);
  if (schedule === null) return { failure: "schedule_not_found" };

  return canEditScheduleContent(actor, schedule) ? { schedule } : { failure: "schedule_denied" };
}

export async function applyClassQuizToSchedule(
  actor: AuthContext,
  input: ApplyClassQuizInput,
  now: Date = new Date(),
): Promise<ApplyClassQuizOutcome> {
  const loaded = await loadEditableSchedule(actor, input.scheduleId);
  if ("failure" in loaded) return { status: loaded.failure };
  const { schedule } = loaded;

  if (timeUtil.getJakartaDateString(schedule.date) < timeUtil.getJakartaDateString(now)) {
    return { status: "schedule_past" };
  }

  const resolution = await resolveUsableBank(actor, input.bankId);
  if (resolution.kind === "failed") return { status: resolution.failure };
  const { bank } = resolution;

  const existingQuiz = await findClassQuizSummaryBySchedule(input.scheduleId);
  if (existingQuiz !== null && (await hasQuizStarted(existingQuiz.id))) {
    return { status: "already_started" };
  }

  const name = (await findUserNameById(actor.userId)) ?? FALLBACK_CREATOR_NAME;
  const { id, isReplacement } = await upsertClassQuiz({
    scheduleId: schedule.id,
    // Cabang kuis mengikuti cabang JADWAL (bukan cabang pelaku), sama dengan aturan akses siswa.
    branchCode: schedule.branchCode,
    title: bank.title,
    sourceBankId: bank.id,
    creatorId: actor.userId,
    creatorName: buildCreatorDisplayName(actor.role, name),
    durationMinutes: input.durationOverwrite ?? bank.durationMinutes ?? CBT_LIMIT.DEFAULT_DURATION_MINUTES,
    questions: bank.questions,
  });

  return { status: "applied", quizId: id, isReplacement, branchCode: schedule.branchCode };
}

export async function distributeQuizToTargets(
  actor: AuthContext,
  input: DistributeQuizInput,
): Promise<DistributeQuizOutcome> {
  const resolution = await resolveUsableBank(actor, input.bankId);
  if (resolution.kind === "failed") return { status: resolution.failure };
  const { bank } = resolution;

  if (input.targetType === QUIZ_TARGET_TYPE.SPECIFIC_STUDENTS) {
    const validIds = await findActiveStudentIdsInScope({
      ids: input.target,
      branchFilter: buildBranchFilter(actor),
    });
    const missingCount = input.target.filter((id) => !validIds.has(id)).length;
    if (missingCount > 0) return { status: "unknown_students", missingCount };
  }

  const name = (await findUserNameById(actor.userId)) ?? FALLBACK_CREATOR_NAME;
  const { id } = await createIndependentQuiz({
    targetType: input.targetType,
    target: input.target,
    branchCode: actor.branchCode,
    title: bank.title,
    sourceBankId: bank.id,
    creatorId: actor.userId,
    creatorName: buildCreatorDisplayName(actor.role, name),
    durationMinutes: input.durationOverwrite ?? bank.durationMinutes ?? CBT_LIMIT.DEFAULT_DURATION_MINUTES,
    questions: bank.questions,
  });

  return { status: "distributed", quizId: id };
}

export async function removeClassQuizFromSchedule(
  actor: AuthContext,
  scheduleId: string,
): Promise<RemoveClassQuizOutcome> {
  const loaded = await loadEditableSchedule(actor, scheduleId);
  if ("failure" in loaded) return { status: loaded.failure };

  const quiz = await findClassQuizSummaryBySchedule(scheduleId);
  if (quiz === null) return { status: "no_quiz" };
  if (await hasQuizStarted(quiz.id)) return { status: "already_started" };

  await deleteClassQuiz(quiz.id);

  return { status: "removed" };
}

export async function loadScheduleQuizStatus(
  actor: AuthContext,
  scheduleId: string,
): Promise<ScheduleQuizStatusOutcome> {
  const schedule = await findScheduleForAttendance(scheduleId);
  if (schedule === null) return { status: "schedule_not_found" };
  if (!canReadScheduleContent(actor, schedule)) return { status: "schedule_denied" };

  return { status: "ok", quiz: await findClassQuizSummaryBySchedule(scheduleId) };
}