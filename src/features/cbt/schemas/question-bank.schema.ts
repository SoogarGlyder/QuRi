import { z, type ZodError } from "zod";

import { isOfficialPhotoUrl } from "@/core/lib/official-photo-url";
import { CBT_LIMIT } from "@/features/cbt/constants/cbt-limit.const";
import { CBT_MESSAGE } from "@/features/cbt/constants/cbt-message.const";
import { QUESTION_TYPE, QUIZ_BANK_LIMITS } from "@/features/cbt/constants/cbt.const";
import { SUBJECT_OPTIONS } from "@/features/learning/constants/academic.const";
import { isValidObjectId } from "@/shared/utils/validation.util";

const VALID_SUBJECTS: ReadonlySet<string> = new Set<string>(SUBJECT_OPTIONS);
const OPTION_LABELS = ["A", "B", "C", "D", "E"] as const;
const VALID_OPTION_COUNTS: readonly number[] = [4, 5];
const TRUE_FALSE_OPTIONS = [{ label: "A", text: "Benar" }, { label: "B", text: "Salah" }] as const;

const DURATION_MESSAGE = `Durasi harus ${QUIZ_BANK_LIMITS.MIN_DURATION_MINUTES}-${QUIZ_BANK_LIMITS.MAX_DURATION_MINUTES} menit.`;
const WEIGHT_MESSAGE = `bobot EXP harus bilangan bulat 0-${QUIZ_BANK_LIMITS.MAX_EXP_WEIGHT}.`;
const IMAGE_MESSAGE = "URL gambar harus HTTPS dari penyimpanan resmi dan tidak terlalu panjang.";

interface NormalizedOption {
  readonly label: string;
  readonly text: string;
}

export const objectIdSchema = z
  .string()
  .refine((value) => isValidObjectId(value), { message: "ID tidak valid." });

/** Form sering mengirim angka sebagai string. */
const numberLike = (schema: z.ZodNumber) =>
  z.preprocess((value) => (typeof value === "string" && value.trim() !== "" ? Number(value) : value), schema);

export const durationSchema = numberLike(
  z
    .number()
    .int(DURATION_MESSAGE)
    .min(QUIZ_BANK_LIMITS.MIN_DURATION_MINUTES, DURATION_MESSAGE)
    .max(QUIZ_BANK_LIMITS.MAX_DURATION_MINUTES, DURATION_MESSAGE),
);

/** Teks yang terlihat dari HTML editor ("<p></p>" dianggap kosong). */
export function getVisibleText(html: string): string {
  return html.replace(/<[^>]*>/g, "").trim();
}

const imageUrlSchema = z
  .string()
  .max(QUIZ_BANK_LIMITS.MAX_IMAGE_URL, IMAGE_MESSAGE)
  .refine((value) => isOfficialPhotoUrl(value), { message: IMAGE_MESSAGE });

const questionBaseSchema = z.object({
  _id: objectIdSchema.optional(),
  questionType: z.enum([
    QUESTION_TYPE.MULTIPLE_CHOICE,
    QUESTION_TYPE.COMPLEX_MULTIPLE_CHOICE,
    QUESTION_TYPE.TRUE_FALSE,
    QUESTION_TYPE.SHORT_ANSWER,
  ]),
  /** HTML dari editor. Sanitasi dilakukan di lapisan render (shared/utils/latex.util). */
  questionText: z.string().trim().max(QUIZ_BANK_LIMITS.MAX_HTML, "pertanyaan terlalu panjang.").default(""),
  imageUrl: z
    .string()
    .trim()
    .nullish()
    .transform((value) => value || null)
    .pipe(imageUrlSchema.nullable()),
  /** `label` dari klien diabaikan: label ditetapkan server menurut urutan (A sampai E). */
  options: z
    .array(z.object({ label: z.string().optional(), text: z.string().trim().default("") }))
    .max(OPTION_LABELS.length, "jumlah opsi harus 4 atau 5.")
    .default([]),
  correctAnswers: z
    .array(z.string().trim().max(QUIZ_BANK_LIMITS.MAX_OPTIONS, "kunci jawaban terlalu panjang."))
    .max(CBT_LIMIT.MAX_ANSWERS_PER_QUESTION, "kunci jawaban terlalu banyak.")
    .default([])
    .transform((answers) => answers.filter((answer) => answer !== "")),
  expWeight: numberLike(
    z.number().int(WEIGHT_MESSAGE).min(0, WEIGHT_MESSAGE).max(QUIZ_BANK_LIMITS.MAX_EXP_WEIGHT, WEIGHT_MESSAGE),
  ).default(CBT_LIMIT.DEFAULT_EXP_WEIGHT),
  explanation: z
    .string()
    .trim()
    .max(QUIZ_BANK_LIMITS.MAX_HTML, "pembahasan terlalu panjang.")
    .nullish()
    .transform((value) => value || null),
});

type BaseQuestion = z.output<typeof questionBaseSchema>;

function withOptions(question: BaseQuestion, options: readonly NormalizedOption[]) {
  return { ...question, options: options.map(({ label, text }) => ({ label, text })) };
}

export const questionInputSchema = questionBaseSchema
  .superRefine((question, context) => {
    const addIssue = (path: readonly (string | number)[], message: string) =>
      context.addIssue({ code: z.ZodIssueCode.custom, path: [...path], message });

    if (getVisibleText(question.questionText) === "" && question.imageUrl === null) {
      addIssue(["questionText"], "pertanyaan wajib diisi.");
    }

    const [firstKey] = question.correctAnswers;

    switch (question.questionType) {
      case QUESTION_TYPE.SHORT_ANSWER:
        if (question.correctAnswers.length !== 1 || firstKey === undefined) {
          addIssue(["correctAnswers"], "kunci isian wajib diisi.");
        }
        return;

      case QUESTION_TYPE.TRUE_FALSE:
        if (question.correctAnswers.length !== 1 || (firstKey !== "A" && firstKey !== "B")) {
          addIssue(["correctAnswers"], "pilih Benar atau Salah sebagai kunci.");
        }
        return;

      case QUESTION_TYPE.MULTIPLE_CHOICE:
      case QUESTION_TYPE.COMPLEX_MULTIPLE_CHOICE: {
        if (!VALID_OPTION_COUNTS.includes(question.options.length)) {
          addIssue(["options"], "jumlah opsi harus 4 atau 5.");
          return;
        }

        question.options.forEach((option, index) => {
          const label = OPTION_LABELS[index];
          if (option.text === "") addIssue(["options", index, "text"], `opsi ${label} wajib diisi.`);
          else if (option.text.length > QUIZ_BANK_LIMITS.MAX_OPTIONS) {
            addIssue(["options", index, "text"], `opsi ${label} terlalu panjang.`);
          }
        });

        const validLabels = new Set<string>(OPTION_LABELS.slice(0, question.options.length));
        const uniqueKeys = new Set(question.correctAnswers);

        if (uniqueKeys.size === 0 || [...uniqueKeys].some((key) => !validLabels.has(key))) {
          addIssue(["correctAnswers"], "kunci jawaban harus salah satu opsi yang ada.");
        } else if (question.questionType === QUESTION_TYPE.MULTIPLE_CHOICE && uniqueKeys.size !== 1) {
          addIssue(["correctAnswers"], "pilihan ganda hanya boleh punya 1 kunci.");
        }
      }
    }
  })
  .transform((question) => {
    switch (question.questionType) {
      case QUESTION_TYPE.SHORT_ANSWER:
        return withOptions(question, []);
      case QUESTION_TYPE.TRUE_FALSE:
        return withOptions(question, TRUE_FALSE_OPTIONS);
      default:
        return {
          ...withOptions(
            question,
            question.options.map((option, index) => ({ label: OPTION_LABELS[index] ?? "", text: option.text })),
          ),
          correctAnswers: [...new Set(question.correctAnswers)].sort(),
        };
    }
  });
export type QuestionInput = z.infer<typeof questionInputSchema>;

export const questionBankPayloadSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Judul Master Soal wajib diisi.")
    .max(QUIZ_BANK_LIMITS.MAX_TITLE, "Judul terlalu panjang."),
  subjectName: z
    .string()
    .trim()
    .refine((value) => VALID_SUBJECTS.has(value), { message: "Mata pelajaran tidak valid." }),
  durationMinutes: durationSchema.optional(),
  questions: z
    .array(questionInputSchema)
    .min(1, "Minimal harus ada 1 soal.")
    .max(QUIZ_BANK_LIMITS.MAX_QUESTIONS, `Maksimal ${QUIZ_BANK_LIMITS.MAX_QUESTIONS} soal per paket.`),
  isOfficial: z.boolean().optional(),
});
export type QuestionBankPayload = z.infer<typeof questionBankPayloadSchema>;

/** Pesan pertama, dengan "Soal #n:" untuk galat di dalam daftar soal (sama dengan layanan lama tim). */
export function describeFirstIssue(error: ZodError): string {
  const issue = error.issues[0];
  if (issue === undefined) return CBT_MESSAGE.INVALID_INPUT;

  const [section, index] = issue.path;

  return section === "questions" && typeof index === "number"
    ? `Soal #${index + 1}: ${issue.message}`
    : issue.message;
}