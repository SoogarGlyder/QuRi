// cbt/utils/exam-answers.util.ts
import { QUESTION_TYPE } from "@/features/cbt/constants/cbt.const";

export type AnswerValue = string | readonly string[];
export type AnswerMap = Readonly<Record<string, AnswerValue>>;
/** Bentuk yang diterima submitQuiz: teks, daftar teks, atau null (tidak dijawab). */
export type SubmissionEntry = string | readonly string[] | null;

export function isAnswered(value: AnswerValue | undefined): boolean {
  if (value === undefined) return false;

  return typeof value === "string" ? value.trim() !== "" : value.length > 0;
}

/** Satu entri per soal MENURUT URUTAN soal yang dilayani server. */
export function buildSubmission(questionIds: readonly string[], answers: AnswerMap): SubmissionEntry[] {
  return questionIds.map((id) => {
    const value = answers[id];
    if (!isAnswered(value) || value === undefined) return null;

    return typeof value === "string" ? value : [...value];
  });
}

export function countUnanswered(questionIds: readonly string[], answers: AnswerMap): number {
  return questionIds.filter((id) => !isAnswered(answers[id])).length;
}

export function selectedLabels(value: AnswerValue | undefined): readonly string[] {
  if (value === undefined) return [];

  return typeof value === "string" ? [value] : value;
}

export function toggleChoice(current: AnswerValue | undefined, label: string): readonly string[] {
  const list = selectedLabels(current);

  return list.includes(label) ? list.filter((item) => item !== label) : [...list, label];
}

/** Server menyederhanakan jawaban satu elemen menjadi teks, jadi pilihan kompleks dikembalikan menjadi daftar. */
export function normalizeReviewAnswer(questionType: string, raw: AnswerValue): AnswerValue {
  if (questionType === QUESTION_TYPE.COMPLEX_MULTIPLE_CHOICE) {
    return typeof raw === "string" ? (raw === "" ? [] : [raw]) : raw;
  }

  return typeof raw === "string" ? raw : (raw[0] ?? "");
}