// cbt/utils/exam-draft.util.ts
import type { AnswerMap, AnswerValue } from "@/features/cbt/utils/exam-answers.util";

export interface ExamDraft {
  readonly answers: AnswerMap;
  readonly violations: number;
}

/** Kunci memuat waktu mulai dari server: ujian yang direset guru tidak mewarisi jawaban lama. */
export function buildDraftKey(parts: { readonly quizId: string; readonly startedAt: string; readonly userId: string }): string {
  return `cbt:${parts.quizId}:${parts.startedAt}:${parts.userId}`;
}

function isAnswerValue(value: unknown): value is AnswerValue {
  return typeof value === "string" || (Array.isArray(value) && value.every((item) => typeof item === "string"));
}

/** Data rusak atau diubah manual menghasilkan null, tidak pernah galat. */
export function parseDraft(raw: string | null): ExamDraft | null {
  if (raw === null) return null;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return null;

    const { answers, violations } = parsed as { answers?: unknown; violations?: unknown };
    if (typeof answers !== "object" || answers === null || Array.isArray(answers)) return null;

    const entries = Object.entries(answers);
    if (!entries.every(([, value]) => isAnswerValue(value))) return null;

    return {
      answers: Object.fromEntries(entries) as AnswerMap,
      violations: typeof violations === "number" && Number.isInteger(violations) && violations >= 0 ? violations : 0,
    };
  } catch {
    return null;
  }
}

export function readDraft(key: string): ExamDraft | null {
  try {
    return typeof window === "undefined" ? null : parseDraft(window.localStorage.getItem(key));
  } catch {
    return null; // penyimpanan bisa tidak tersedia (mode privat, penuh)
  }
}

export function writeDraft(key: string, draft: ExamDraft): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(draft));
  } catch {
    // Jawaban tetap ada di memori; hanya pemulihan setelah muat ulang yang hilang.
  }
}

export function clearDraft(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Diabaikan.
  }
}