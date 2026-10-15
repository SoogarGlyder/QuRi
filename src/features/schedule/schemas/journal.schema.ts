import { z } from "zod";

import {
  MANUAL_ATTENDANCE_STATUSES,
  type ManualAttendanceStatus,
} from "@/features/attendance";
import {
  JOURNAL_LIMIT,
  SCHEDULE_LIMIT,
} from "@/features/schedule/constants/schedule-limit.const";
import { isOfficialPhotoUrl } from "@/features/schedule/schemas/photo-url";
import { SYSTEM_LABEL } from "@/shared/constants/ui.const";
import { isValidObjectId } from "@/shared/utils/validation.util";

const MAX_NOTES_LENGTH = 255;

const journalTextSchema = z
  .string()
  .trim()
  .max(SCHEDULE_LIMIT.MAX_JOURNAL_TEXT_LENGTH, "Teks terlalu panjang.");

const photoUrlSchema = z
  .string()
  .max(SCHEDULE_LIMIT.MAX_PHOTO_URL_LENGTH, "URL foto terlalu panjang.")
  .refine((value) => isOfficialPhotoUrl(value), { message: "URL foto tidak valid." });

/** Menerima array atau string dipisah koma (format lama); menghapus entri kosong dan duplikat. */
const boardGallerySchema = z
  .preprocess(
    (value) => (typeof value === "string" ? value.split(",") : value),
    z.array(z.string()).max(SCHEDULE_LIMIT.MAX_BOARD_PHOTOS * 2),
  )
  .transform((links) => [
    ...new Set(links.map((link) => link.trim()).filter((link) => link !== "")),
  ])
  .pipe(
    z
      .array(photoUrlSchema)
      .max(SCHEDULE_LIMIT.MAX_BOARD_PHOTOS, `Maksimal ${SCHEDULE_LIMIT.MAX_BOARD_PHOTOS} foto papan tulis.`),
  );

const groupPhotoSchema = z
  .string()
  .trim()
  .nullish()
  .transform((value) => value || null)
  .pipe(photoUrlSchema.nullable());

export const journalContentSchema = z.object({
  chapter: journalTextSchema,
  subChapter: journalTextSchema.optional().transform((value) => value ?? ""),
  boardGallery: boardGallerySchema,
  groupPhoto: groupPhotoSchema,
});
export type JournalContent = z.infer<typeof journalContentSchema>;

/** Jalur guru mewajibkan materi (bab). */
export const teacherJournalContentSchema = journalContentSchema.extend({
  chapter: journalTextSchema.min(1, "Materi (Bab) wajib diisi!"),
});

export interface JournalEntry {
  /** Diisi pada jalur guru. */
  readonly studentId: string | null;
  /** Diisi pada jalur admin (entri menunjuk sesi yang sudah ada). */
  readonly sessionId: string | null;
  /** null = status tidak diubah. */
  readonly status: ManualAttendanceStatus | null;
  /** undefined = tidak diubah, null = dikosongkan. */
  readonly notes: string | null | undefined;
  readonly testScore: number | null | undefined;
  readonly extraConsulMinutes: number | undefined;
}

/** "" mengosongkan nilai, undefined = tidak diubah. */
const scoreInputSchema = z.preprocess(
  (value) => (value === "" ? null : typeof value === "string" ? Number(value) : value),
  z
    .number()
    .min(0, "Nilai minimal 0.")
    .max(JOURNAL_LIMIT.MAX_TEST_SCORE, `Nilai maksimal ${JOURNAL_LIMIT.MAX_TEST_SCORE}.`)
    .nullable()
    .optional(),
);

const extraMinutesInputSchema = z.preprocess(
  (value) =>
    value === "" || value === null ? 0 : typeof value === "string" ? Number(value) : value,
  z
    .number()
    .int("Menit tambahan harus bilangan bulat.")
    .min(0)
    .max(JOURNAL_LIMIT.MAX_EXTRA_CONSULTATION_MINUTES, "Menit tambahan terlalu besar.")
    .optional(),
);

const teacherStatusSchema = z.preprocess(
  (value) => (typeof value === "string" ? value.trim().toLowerCase() : value),
  z.union([z.literal(SYSTEM_LABEL.NOT_ATTENDED), z.enum(MANUAL_ATTENDANCE_STATUSES)]),
);

const adminEntrySchema = z
  .object({
    sessionId: z.string().nullish(),
    extraConsulMinutes: extraMinutesInputSchema,
    testScore: scoreInputSchema,
  })
  .transform(
    (entry): JournalEntry => ({
      studentId: null,
      sessionId: entry.sessionId || null,
      status: null,
      notes: undefined,
      testScore: entry.testScore,
      extraConsulMinutes: entry.extraConsulMinutes,
    }),
  );

const teacherEntrySchema = z
  .object({
    studentId: z.string().refine((value) => isValidObjectId(value), { message: "ID Siswa tidak valid." }),
    attendanceStatus: teacherStatusSchema,
    notes: z.string().trim().max(MAX_NOTES_LENGTH, "Catatan terlalu panjang.").nullish(),
    testScore: scoreInputSchema,
  })
  .transform(
    (entry): JournalEntry => ({
      studentId: entry.studentId,
      sessionId: null,
      status: entry.attendanceStatus === SYSTEM_LABEL.NOT_ATTENDED ? null : entry.attendanceStatus,
      notes: entry.notes || null,
      testScore: entry.testScore,
      extraConsulMinutes: undefined,
    }),
  );

export const adminJournalEntriesSchema = z
  .array(adminEntrySchema)
  .max(JOURNAL_LIMIT.MAX_ENTRIES, "Terlalu banyak entri.")
  .default([]);

export const teacherJournalEntriesSchema = z
  .array(teacherEntrySchema)
  .max(JOURNAL_LIMIT.MAX_ENTRIES, "Terlalu banyak entri.")
  .default([]);