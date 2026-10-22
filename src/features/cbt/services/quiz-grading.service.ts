import { CBT_LIMIT } from "@/features/cbt/constants/cbt-limit.const";
import { QUESTION_TYPE, type QuestionType } from "@/features/cbt/constants/cbt.const";

export interface GradableQuestion {
  readonly id: string;
  readonly questionType: QuestionType;
  readonly expWeight: number;
  readonly correctAnswers: readonly string[];
}

export interface QuestionVerdict {
  readonly questionId: string;
  readonly studentAnswers: readonly string[];
  readonly isCorrect: boolean;
}

export interface GradingResult {
  readonly verdicts: readonly QuestionVerdict[];
  readonly correctCount: number;
  readonly incorrectCount: number;
  readonly earnedExp: number;
  readonly maxExp: number;
  readonly score: number;
}

export function normalizeAnswer(value: string): string {
  return value.trim().toLowerCase();
}

function normalizeAll(values: readonly string[]): readonly string[] {
  return values.map(normalizeAnswer).filter((value) => value !== "");
}

function resolveWeight(weight: number): number {
  return Number.isFinite(weight) && weight >= 0 ? weight : CBT_LIMIT.DEFAULT_EXP_WEIGHT;
}

function isSameSet(first: readonly string[], second: readonly string[]): boolean {
  const left = [...new Set(first)].sort();
  const right = [...new Set(second)].sort();

  return left.length === right.length && left.every((value, index) => value === right[index]);
}

/**
 * Jawaban kosong dan soal tanpa kunci TIDAK PERNAH benar.
 * PG dan BENAR_SALAH: tepat satu jawaban yang sama dengan kunci pertama. PG_KOMPLEKS: himpunan jawaban sama
 * dengan himpunan kunci (urutan bebas). ISIAN: tepat satu jawaban yang sama dengan salah satu kunci.
 */
export function isAnswerCorrect(question: GradableQuestion, answers: readonly string[]): boolean {
  const keys = normalizeAll(question.correctAnswers);
  const given = normalizeAll(answers);
  if (keys.length === 0 || given.length === 0) return false;

  switch (question.questionType) {
    case QUESTION_TYPE.COMPLEX_MULTIPLE_CHOICE:
      return isSameSet(given, keys);
    case QUESTION_TYPE.SHORT_ANSWER:
      return given.length === 1 && keys.includes(given[0] ?? "");
    case QUESTION_TYPE.MULTIPLE_CHOICE:
    case QUESTION_TYPE.TRUE_FALSE:
      return given.length === 1 && given[0] === keys[0];
  }
}

/**
 * Menilai SELURUH soal (urutan yang dilayani server). Soal tanpa jawaban dihitung salah,
 * jadi mengirim sebagian jawaban tidak pernah menaikkan skor.
 */
export function gradeQuiz(
  questions: readonly GradableQuestion[],
  answers: readonly (readonly string[])[],
): GradingResult {
  const graded = questions.map((question, index) => {
    const studentAnswers = answers[index] ?? [];

    return {
      weight: resolveWeight(question.expWeight),
      verdict: {
        questionId: question.id,
        studentAnswers,
        isCorrect: isAnswerCorrect(question, studentAnswers),
      },
    };
  });

  const correct = graded.filter(({ verdict }) => verdict.isCorrect);
  const maxExp = graded.reduce((total, { weight }) => total + weight, 0);
  const earnedExp = correct.reduce((total, { weight }) => total + weight, 0);

  const score =
    maxExp > 0
      ? Math.round((earnedExp / maxExp) * 100)
      : questions.length > 0
        ? Math.round((correct.length / questions.length) * 100)
        : 0;

  return {
    verdicts: graded.map(({ verdict }) => verdict),
    correctCount: correct.length,
    incorrectCount: questions.length - correct.length,
    earnedExp,
    maxExp,
    score,
  };
}