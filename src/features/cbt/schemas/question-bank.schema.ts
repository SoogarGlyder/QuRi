import { z } from "zod";

import { isOfficialPhotoUrl } from "@/core/lib/official-photo-url";
import { CBT_LIMIT } from "@/features/cbt/constants/cbt-limit.const";
import { QUESTION_TYPE } from "@/features/cbt/constants/cbt.const";
import { normalizeAnswer } from "@/features/cbt/services/quiz-grading.service";
import { SUBJECT_OPTIONS } from "@/features/learning/constants/academic.const";
import { isValidObjectId } from "@/shared/utils/validation.util";

const VALID_SUBJECTS: ReadonlySet<string> = new Set<string>(SUBJECT_OPTIONS);

export const objectIdSchema = z
  .string()
  .refine((value) => isValidObjectId(value), { message: "ID tidak valid." });

/** Form sering mengirim angka sebagai string. */
const numberLike = (schema: z.ZodNumber) =>
  z.preprocess((value) => (typeof value === "string" && value.trim() !== "" ? Number(value) : value), schema);

export const durationSchema = numberLike(
  z
    .number()
    .int("Durasi harus bilangan bulat.")
    .min(CBT_LIMIT.MIN_DURATION_MINUTES, `Durasi minimal ${CBT_LIMIT.MIN_DURATION_MINUTES} menit.`)
    .max(CBT_LIMIT.MAX_DURATION_MINUTES, `Durasi maksimal ${CBT_LIMIT.MAX_DURATION_MINUTES} menit.`),
);

const optionSchema = z.object({
  label: z.string().trim().min(1, "Label opsi wajib diisi.").max(CBT_LIMIT.MAX_OPTION_LABEL_LENGTH),
  text: z.string().trim().min(1, "Teks opsi wajib diisi.").max(CBT_LIMIT.MAX_OPTION_TEXT_LENGTH),
});

const imageUrlSchema = z
  .string()
  .max(CBT_LIMIT.MAX_IMAGE_URL_LENGTH, "URL gambar terlalu panjang.")
  .refine((value) => isOfficialPhotoUrl(value), { message: "URL gambar tidak valid." });

const questionBaseSchema = z.object({
  _id: objectIdSchema.optional(),
  questionType: z
    .enum([
      QUESTION_TYPE.MULTIPLE_CHOICE,
      QUESTION_TYPE.COMPLEX_MULTIPLE_CHOICE,
      QUESTION_TYPE.TRUE_FALSE,
      QUESTION_TYPE.SHORT_ANSWER,
    ])
    .default(QUESTION_TYPE.MULTIPLE_CHOICE),
  questionText: z
    .string()
    .trim()
    .min(1, "Teks soal wajib diisi.")
    .max(CBT_LIMIT.MAX_QUESTION_TEXT_LENGTH, "Teks soal terlalu panjang."),
  imageUrl: z
    .string()
    .trim()
    .nullish()
    .transform((value) => value || null)
    .pipe(imageUrlSchema.nullable()),
  options: z.array(optionSchema).max(CBT_LIMIT.MAX_OPTIONS, "Terlalu banyak opsi jawaban.").default([]),
  correctAnswers: z
    .array(z.string().trim().max(CBT_LIMIT.MAX_ANSWER_LENGTH))
    .max(CBT_LIMIT.MAX_ANSWERS_PER_QUESTION)
    .transform((answers) => answers.filter((answer) => answer !== "")),
  expWeight: numberLike(
    z
      .number()
      .int("Bobot EXP harus bilangan bulat.")
      .min(0, "Bobot EXP minimal 0.")
      .max(CBT_LIMIT.MAX_EXP_WEIGHT, `Bobot EXP maksimal ${CBT_LIMIT.MAX_EXP_WEIGHT}.`),
  ).default(CBT_LIMIT.DEFAULT_EXP_WEIGHT),
  explanation: z
    .string()
    .trim()
    .max(CBT_LIMIT.MAX_EXPLANATION_LENGTH, "Pembahasan terlalu panjang.")
    .nullish()
    .transform((value) => value || null),
});

export const questionInputSchema = questionBaseSchema
  .superRefine((question, context) => {
    const isShortAnswer = question.questionType === QUESTION_TYPE.SHORT_ANSWER;
    const addIssue = (path: string, message: string) =>
      context.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });

    if (question.correctAnswers.length === 0) addIssue("correctAnswers", "Kunci jawaban wajib diisi.");
    if (isShortAnswer) return;

    const labels = question.options.map(({ label }) => normalizeAnswer(label));
    if (question.options.length < CBT_LIMIT.MIN_OPTIONS) {
      addIssue("options", "Soal pilihan wajib memiliki minimal 2 opsi jawaban.");
    }
    if (new Set(labels).size !== labels.length) addIssue("options", "Label opsi tidak boleh ganda.");

    // Kunci boleh berupa label ("A") atau teks opsi: data lama bisa memakai salah satunya.
    const knownAnswers = new Set(
      question.options.flatMap(({ label, text }) => [normalizeAnswer(label), normalizeAnswer(text)]),
    );
    if (question.correctAnswers.some((answer) => !knownAnswers.has(normalizeAnswer(answer)))) {
      addIssue("correctAnswers", "Kunci jawaban harus sesuai dengan salah satu opsi.");
    }
    if (question.questionType !== QUESTION_TYPE.COMPLEX_MULTIPLE_CHOICE && question.correctAnswers.length > 1) {
      addIssue("correctAnswers", "Jenis soal ini hanya boleh memiliki satu kunci jawaban.");
    }
  })
  .transform((question) =>
    question.questionType === QUESTION_TYPE.SHORT_ANSWER ? { ...question, options: [] } : question
  );
export type QuestionInput = z.infer<typeof questionInputSchema>;

export const questionBankPayloadSchema = z.object({
  title: z.string().trim().min(1, "Judul wajib diisi.").max(CBT_LIMIT.MAX_TITLE_LENGTH, "Judul terlalu panjang."),
  subjectName: z
    .string()
    .trim()
    .refine((value) => VALID_SUBJECTS.has(value), { message: "Mata pelajaran tidak valid." }),
  durationMinutes: durationSchema.optional(),
  questions: z.array(questionInputSchema).max(CBT_LIMIT.MAX_QUESTIONS, "Terlalu banyak soal."),
  isOfficial: z.boolean().optional(),
});
export type QuestionBankPayload = z.infer<typeof questionBankPayloadSchema>;