import { z } from "zod";

import { CBT_LIMIT } from "@/features/cbt/constants/cbt-limit.const";
import { objectIdSchema } from "@/features/cbt/schemas/question-bank.schema";

export const quizIdSchema = objectIdSchema;
export const scheduleIdSchema = objectIdSchema;
export const studentIdSchema = objectIdSchema;

const answerText = z.string().max(CBT_LIMIT.MAX_ANSWER_LENGTH, "Jawaban terlalu panjang.");

/**
 * Satu entri per soal MENURUT URUTAN YANG DILAYANI. Entri tunggal menjadi [teks], null menjadi [],
 * dan pilihan ganda kompleks berupa array teks.
 */
export const submittedAnswersSchema = z
  .array(
    z.union([
      answerText.transform((value): readonly string[] => [value]),
      z.array(answerText).max(CBT_LIMIT.MAX_ANSWERS_PER_QUESTION).transform((values): readonly string[] => values),
      z.null().transform((): readonly string[] => []),
    ]),
  )
  .max(CBT_LIMIT.MAX_QUESTIONS, "Terlalu banyak jawaban.");
export type SubmittedAnswers = z.infer<typeof submittedAnswersSchema>;