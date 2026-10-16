import mongoose from "mongoose";

import { CBT_LIMIT } from "@/features/cbt/constants/cbt-limit.const";
import type { QuestionType } from "@/features/cbt/constants/cbt.const";
import type { StoredQuestion, WritableQuestion } from "@/features/cbt/types/cbt.type";

export interface QuestionDocument {
  readonly _id: mongoose.Types.ObjectId;
  readonly questionType: QuestionType;
  readonly questionText: string;
  readonly imageUrl?: string | null;
  readonly options?: readonly { readonly label?: string; readonly text?: string }[];
  readonly correctAnswers?: readonly string[];
  readonly expWeight?: number;
  readonly explanation?: string | null;
}

export function toStoredQuestion(document: QuestionDocument): StoredQuestion {
  return {
    id: document._id.toString(),
    questionType: document.questionType,
    questionText: document.questionText,
    imageUrl: document.imageUrl ?? null,
    options: (document.options ?? []).map((option) => ({
      label: option.label ?? "",
      text: option.text ?? "",
    })),
    correctAnswers: [...(document.correctAnswers ?? [])],
    expWeight:
      typeof document.expWeight === "number" && Number.isFinite(document.expWeight)
        ? document.expWeight
        : CBT_LIMIT.DEFAULT_EXP_WEIGHT,
    explanation: document.explanation ?? null,
  };
}

export function toQuestionWrite(question: WritableQuestion) {
  return {
    ...(question.id !== undefined && { _id: new mongoose.Types.ObjectId(question.id) }),
    questionType: question.questionType,
    questionText: question.questionText,
    imageUrl: question.imageUrl,
    options: question.options.map(({ label, text }) => ({ label, text })),
    correctAnswers: [...question.correctAnswers],
    expWeight: question.expWeight,
    explanation: question.explanation,
  };
}