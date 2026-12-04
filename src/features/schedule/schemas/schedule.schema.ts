import { z } from "zod";

import {
  CLASS_OPTIONS,
  SUBJECT_OPTIONS,
} from "@/features/learning/constants/academic.const";
import { SCHEDULE_BATCH_MESSAGE } from "@/features/schedule/constants/schedule-batch.const";
import { SCHEDULE_LIMIT } from "@/features/schedule/constants/schedule-limit.const";
import { TIME_PATTERN } from "@/shared/constants/time.const";
import { isDateKey } from "@/shared/utils/date-key.util";
import { timeUtil } from "@/shared/utils/time.util";
import { isValidObjectId } from "@/shared/utils/validation.util";

const VALID_SUBJECTS: ReadonlySet<string> = new Set<string>(SUBJECT_OPTIONS);
const VALID_CLASSES: ReadonlySet<string> = new Set<string>(CLASS_OPTIONS);

/** Form sering mengirim "" untuk "tidak diubah". */
function blankToUndefined(value: unknown): unknown {
  return value === null || (typeof value === "string" && value.trim() === "") ? undefined : value;
}

export const scheduleIdSchema = z
  .string()
  .refine((value) => isValidObjectId(value), { message: "ID Jadwal tidak valid." });

/** Menerima "YYYY-MM-DD" atau tanggal ISO lengkap (dinormalisasi ke tanggal kalender Jakarta). */
export const dateKeyInputSchema = z.preprocess(
  (value) => {
    if (typeof value !== "string") return value;

    const text = value.trim();
    if (isDateKey(text)) return text;

    const parsed = new Date(text);
    return Number.isNaN(parsed.getTime()) ? text : timeUtil.getJakartaDateString(parsed);
  },
  z.string().refine((value) => isDateKey(value), { message: "Tanggal tidak valid." }),
);

const subjectSchema = z
  .string()
  .trim()
  .refine((value) => VALID_SUBJECTS.has(value), { message: "Mata pelajaran tidak valid." });

const classSchema = z
  .string()
  .trim()
  .refine((value) => VALID_CLASSES.has(value), { message: "Kelas tidak valid." });

const timeSchema = z.string().trim().regex(TIME_PATTERN, "Format jam harus HH:mm.");

const teacherKeywordSchema = z
  .string()
  .trim()
  .min(1, "Kode Guru wajib diisi.")
  .max(SCHEDULE_LIMIT.MAX_TEACHER_KEYWORD_LENGTH, "Kode Guru terlalu panjang.");

const meetingNumberSchema = z.preprocess(
  (value) => (typeof value === "string" && value.trim() !== "" ? Number(value) : value),
  z
    .number()
    .int("Pertemuan harus bilangan bulat.")
    .min(1, "Pertemuan minimal 1.")
    .max(SCHEDULE_LIMIT.MAX_MEETING_NUMBER, "Nomor pertemuan terlalu besar."),
);

function hasAnyDefinedValue(data: Record<string, unknown>): boolean {
  return Object.values(data).some((value) => value !== undefined);
}

export const scheduleCreateSchema = z
  .object({
    teacher: teacherKeywordSchema,
    date: dateKeyInputSchema,
    subjectName: subjectSchema,
    targetClass: classSchema,
    startTime: timeSchema,
    endTime: timeSchema,
    meetingNumber: meetingNumberSchema,
  })
  .refine(({ startTime, endTime }) => endTime > startTime, {
    path: ["endTime"],
    message: "Jam selesai harus setelah jam mulai.",
  });
export type ScheduleCreateInput = z.infer<typeof scheduleCreateSchema>;

export const scheduleUpdateSchema = z
  .object({
    date: z.preprocess(blankToUndefined, dateKeyInputSchema.optional()),
    subjectName: z.preprocess(blankToUndefined, subjectSchema.optional()),
    targetClass: z.preprocess(blankToUndefined, classSchema.optional()),
    teacher: z.preprocess(blankToUndefined, teacherKeywordSchema.optional()),
    startTime: z.preprocess(blankToUndefined, timeSchema.optional()),
    endTime: z.preprocess(blankToUndefined, timeSchema.optional()),
  })
  .refine(hasAnyDefinedValue, { message: "Tidak ada data yang diubah." })
  .refine(({ startTime, endTime }) => (startTime === undefined) === (endTime === undefined), {
    path: ["endTime"],
    message: "Jam mulai dan jam selesai harus diisi bersamaan.",
  })
  .refine(
    ({ startTime, endTime }) =>
      startTime === undefined || endTime === undefined || endTime > startTime,
    { path: ["endTime"], message: "Jam selesai harus setelah jam mulai." },
  );
export type ScheduleUpdateInput = z.infer<typeof scheduleUpdateSchema>;

export const scheduleListInputSchema = z.object({
  from: z.preprocess(blankToUndefined, dateKeyInputSchema.optional()),
  to: z.preprocess(blankToUndefined, dateKeyInputSchema.optional()),
});
export type ScheduleListInput = z.infer<typeof scheduleListInputSchema>;

export type ScheduleBatchParseResult =
  | { readonly ok: true; readonly rows: readonly ScheduleCreateInput[] }

  | { readonly ok: false; readonly rowNumber: number | null; readonly message: string };

/** Berhenti di baris pertama yang tidak valid, dengan nomor barisnya. */
export function parseScheduleBatch(input: unknown): ScheduleBatchParseResult {
  if (!Array.isArray(input) || input.length === 0) {
    return { ok: false, rowNumber: null, message: SCHEDULE_BATCH_MESSAGE.EMPTY };
  }
  if (input.length > SCHEDULE_LIMIT.MAX_BATCH_SCHEDULES) {
    return {
      ok: false,
      rowNumber: null,
      message: SCHEDULE_BATCH_MESSAGE.TOO_MANY(SCHEDULE_LIMIT.MAX_BATCH_SCHEDULES),
    };
  }

  const rows: ScheduleCreateInput[] = [];
  for (const [index, row] of input.entries()) {
    const parsed = scheduleCreateSchema.safeParse(row);
    if (!parsed.success) {
      return {
        ok: false,
        rowNumber: index + 1,
        message: parsed.error.issues[0]?.message ?? "Data tidak valid.",
      };
    }
    rows.push(parsed.data);
  }

  return { ok: true, rows };
}
