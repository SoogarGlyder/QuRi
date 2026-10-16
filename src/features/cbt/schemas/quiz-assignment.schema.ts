import { z } from "zod";

import { CBT_LIMIT } from "@/features/cbt/constants/cbt-limit.const";
import { QUIZ_TARGET_TYPE } from "@/features/cbt/constants/cbt.const";
import { durationSchema, objectIdSchema } from "@/features/cbt/schemas/question-bank.schema";
import { CLASS_OPTIONS } from "@/features/learning/constants/academic.const";

const VALID_CLASSES: ReadonlySet<string> = new Set<string>(CLASS_OPTIONS);

/** 0, null, dan "" berarti "pakai durasi bank". */
const durationOverwriteSchema = z.preprocess(
  (value) => (value === 0 || value === null || value === "" ? undefined : value),
  durationSchema.optional(),
);

export const applyClassQuizSchema = z.object({
  bankId: objectIdSchema,
  scheduleId: objectIdSchema,
  durationOverwrite: durationOverwriteSchema,
});
export type ApplyClassQuizInput = z.infer<typeof applyClassQuizSchema>;

const studentIdsSchema = z.preprocess(
  (value) => (typeof value === "string" ? [value] : value),
  z
    .array(objectIdSchema)
    .min(1, "Pilih minimal satu siswa.")
    .max(CBT_LIMIT.MAX_TARGET_STUDENTS, `Maksimal ${CBT_LIMIT.MAX_TARGET_STUDENTS} siswa.`)
    .transform((ids) => [...new Set(ids)]),
);

const sharedShape = { bankId: objectIdSchema, durationOverwrite: durationOverwriteSchema };

export const distributeQuizSchema = z.discriminatedUnion("targetType", [
  z.object({
    ...sharedShape,
    targetType: z.literal(QUIZ_TARGET_TYPE.CLASS),
    target: z
      .string()
      .trim()
      .refine((value) => VALID_CLASSES.has(value), { message: "Kelas tidak valid." }),
  }),
  z.object({
    ...sharedShape,
    targetType: z.literal(QUIZ_TARGET_TYPE.SPECIFIC_STUDENTS),
    target: studentIdsSchema,
  }),
]);
export type DistributeQuizInput = z.infer<typeof distributeQuizSchema>;