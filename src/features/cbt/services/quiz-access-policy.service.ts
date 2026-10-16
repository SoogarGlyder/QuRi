import { QUIZ_CATEGORY, QUIZ_TARGET_TYPE } from "@/features/cbt/constants/cbt.const";
import type { QuizSubject } from "@/features/cbt/types/cbt.type";
import { BRANCH_ID } from "@/features/users/constants/branch.const";

export type QuizAccessDenial =
  | "quiz_inactive"
  | "schedule_missing"
  | "branch_mismatch"
  | "wrong_class"
  | "not_a_recipient"
  | "unknown_target"
  | "no_attendance"
  | "schedule_ended";

export type QuizAccessDecision =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: QuizAccessDenial };

export interface QuizViewer {
  readonly userId: string;
  readonly branchCode: string;
  readonly studentClass: string | null;
}

export interface ClassScheduleContext {
  readonly targetClass: string;
  /** Tanggal jadwal (YYYY-MM-DD, zona Jakarta). */
  readonly dateKey: string;
  /** Cabang jadwal = cabang kuis kelas. Sumber kebenaran: salinan di dokumen kuis bisa usang pada data lama. */
  readonly branchCode: string;
}

export interface StartContext {
  readonly hasPresentSession: boolean;
  readonly todayKey: string;
}

type ParsedTarget =
  | { readonly kind: "class"; readonly className: string }
  | { readonly kind: "students"; readonly ids: readonly string[] };

const ALLOWED: QuizAccessDecision = { ok: true };

function deny(reason: QuizAccessDenial): QuizAccessDecision {
  return { ok: false, reason };
}

function readTarget(quiz: QuizSubject): ParsedTarget | null {
  if (quiz.targetType === QUIZ_TARGET_TYPE.CLASS && typeof quiz.target === "string") {
    return { kind: "class", className: quiz.target };
  }

  const isStudentList =
    Array.isArray(quiz.target) && quiz.target.every((id): id is string => typeof id === "string");
  if (quiz.targetType === QUIZ_TARGET_TYPE.SPECIFIC_STUDENTS && isStudentList) {
    return { kind: "students", ids: quiz.target as readonly string[] };
  }

  return null;
}

/**
 * Siapa yang BOLEH MELIHAT kuis (untuk ketersediaan dan tombol "kerjakan"):
 * - Kuis kelas: cabang sama dan siswa berada di kelas jadwal.
 * - Kuis mandiri: cabang sama (konten pusat berlaku untuk semua cabang) dan target cocok.
 *   Jenis target yang tidak dikenal ditolak.
 */
export function decideQuizVisibility(
  quiz: QuizSubject,
  viewer: QuizViewer,
  schedule: ClassScheduleContext | null,
): QuizAccessDecision {
  if (!quiz.isActive) return deny("quiz_inactive");

  if (quiz.category === QUIZ_CATEGORY.CLASS) {
    if (quiz.scheduleId === null || schedule === null) return deny("schedule_missing");
    if (schedule.branchCode !== viewer.branchCode) return deny("branch_mismatch");

    return schedule.targetClass === viewer.studentClass ? ALLOWED : deny("wrong_class");
  }

  if (quiz.branchCode !== viewer.branchCode && quiz.branchCode !== BRANCH_ID.CENTER) {
    return deny("branch_mismatch");
  }

  const target = readTarget(quiz);
  if (target === null) return deny("unknown_target");
  if (target.kind === "class") {
    return target.className === viewer.studentClass ? ALLOWED : deny("wrong_class");
  }

  return target.ids.includes(viewer.userId) ? ALLOWED : deny("not_a_recipient");
}

/** Siapa yang BOLEH MULAI mengerjakan. Kuis kelas juga mensyaratkan sesi absensi dan hari jadwal. */
export function decideQuizStart(
  quiz: QuizSubject,
  viewer: QuizViewer,
  schedule: ClassScheduleContext | null,
  context: StartContext,
): QuizAccessDecision {
  const visibility = decideQuizVisibility(quiz, viewer, schedule);
  if (!visibility.ok || quiz.category !== QUIZ_CATEGORY.CLASS || schedule === null) return visibility;

  if (!context.hasPresentSession) return deny("no_attendance");

  return context.todayKey > schedule.dateKey ? deny("schedule_ended") : ALLOWED;
}