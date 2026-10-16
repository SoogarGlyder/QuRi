import type {
  QuestionType,
  QuizCategory,
  QuizTargetType,
} from "@/features/cbt/constants/cbt.const";

export interface QuizOption {
  readonly label: string;
  readonly text: string;
}

export interface StoredQuestion {
  readonly id: string;
  readonly questionType: QuestionType;
  readonly questionText: string;
  readonly imageUrl: string | null;
  readonly options: readonly QuizOption[];
  readonly correctAnswers: readonly string[];
  readonly expWeight: number;
  readonly explanation: string | null;
}

/** Soal yang akan ditulis; `id` kosong berarti soal baru. */
export type WritableQuestion = Omit<StoredQuestion, "id"> & { readonly id?: string | undefined };

/** Bagian kuis yang dibutuhkan kebijakan akses. */
export interface QuizSubject {
  readonly category: QuizCategory;
  readonly isActive: boolean;
  readonly branchCode: string;
  readonly scheduleId: string | null;
  readonly targetType: QuizTargetType | null;
  readonly target: unknown;
}