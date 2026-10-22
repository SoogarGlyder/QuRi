import { z } from "zod";

import {
  ATTENDANCE_CONFIG,
  SESSION_STATUS,
  MANUAL_STUDENT_ATTENDANCE,
} from "@/features/attendance/constants/attendance.const";
import { SUBJECT_OPTIONS } from "@/features/learning/constants/academic.const";
import { isDateKey } from "@/shared/utils/date-key.util";
import { isValidObjectId } from "@/shared/utils/validation.util";

export const INDEPENDENT_COMPANION = "MANDIRI";

const VALID_SUBJECTS: ReadonlySet<string> = new Set<string>(SUBJECT_OPTIONS);

/** Form sering mengirim "" atau null untuk "tidak diisi". */
function blankToUndefined(value: unknown): unknown {
  return value === null || (typeof value === "string" && value.trim() === "") ? undefined : value;
}

export const objectIdSchema = z
  .string()
  .refine((value) => isValidObjectId(value), { message: "ID tidak valid." });

const subjectSchema = z
  .string()
  .trim()
  .refine((value) => VALID_SUBJECTS.has(value), { message: "Mata pelajaran tidak valid." });

const companionSchema = z.union([z.literal(INDEPENDENT_COMPANION), objectIdSchema]);

/** Hasil `navigator.geolocation`: accuracy = coords.accuracy, capturedAtMs = position.timestamp. */
export const locationReadingSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  accuracyMeters: z.number().min(0).max(1_000_000),
  capturedAtMs: z.number().int().positive(),
});
export type LocationReadingInput = z.infer<typeof locationReadingSchema>;

export const scanInputSchema = z.object({
  qrText: z.string().trim().min(1).max(ATTENDANCE_CONFIG.MAX_QR_TEXT_LENGTH),
  selectedSubject: z.preprocess(blankToUndefined, subjectSchema.optional()),
  selectedTeacher: z.preprocess(blankToUndefined, companionSchema.optional()),
  location: z.preprocess(blankToUndefined, locationReadingSchema.optional()),
});
export type ScanInput = z.infer<typeof scanInputSchema>;

export const MANUAL_ATTENDANCE_STATUSES = [
  SESSION_STATUS.COMPLETED.id,
  SESSION_STATUS.ALPA.id,
  SESSION_STATUS.SICK.id,
  SESSION_STATUS.EXCUSED.id,
  SESSION_STATUS.ABSENT.id,
] as const;

export type ManualAttendanceStatus = (typeof MANUAL_ATTENDANCE_STATUSES)[number];

export const manualAttendanceSchema = z.object({
  studentId: objectIdSchema,
  scheduleId: objectIdSchema,
  status: z.enum(MANUAL_ATTENDANCE_STATUSES),
  notes: z
    .string()
    .trim()
    .max(MANUAL_STUDENT_ATTENDANCE.MAX_NOTE_LENGTH, "Catatan terlalu panjang.")
    .nullish()
    .transform((value) => value || null),
});
export type ManualAttendanceInput = z.infer<typeof manualAttendanceSchema>;

export const forceStopSchema = z.object({
  sessionId: objectIdSchema,
  durationMinutes: z.number().int().min(0).max(ATTENDANCE_CONFIG.MAX_FORCE_STOP_MINUTES),
});

const dateKeySchema = z
  .string()
  .refine((value) => isDateKey(value), { message: "Tanggal harus berformat YYYY-MM-DD." });

export const consultationHistoryInputSchema = z
  .object({
    page: z.number().int().min(1).optional(),
    pageSize: z.number().int().min(1).max(ATTENDANCE_CONFIG.CONSULTATION_HISTORY_MAX_PAGE_SIZE).optional(),
    from: dateKeySchema.optional(),
    to: dateKeySchema.optional(),
  })
  .refine(({ from, to }) => from === undefined || to === undefined || from <= to, {
    message: "Tanggal awal harus sebelum tanggal akhir.",
  });

export const staffScanInputSchema = z.object({
  qrText: z.string().trim().min(1).max(ATTENDANCE_CONFIG.MAX_QR_TEXT_LENGTH),
  location: z.preprocess(blankToUndefined, locationReadingSchema.optional()),
});
export type StaffScanInput = z.infer<typeof staffScanInputSchema>;