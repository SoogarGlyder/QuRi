import { z } from "zod";

import { MANUAL_STAFF_ATTENDANCE } from "@/features/attendance/constants/attendance.const";
import { STAFF_ATTENDANCE_ADMIN_LIMIT } from "@/features/attendance/constants/staff-attendance-admin.const";
import { isDateKey } from "@/shared/utils/date-key.util";
import { isValidObjectId } from "@/shared/utils/validation.util";

const numberLike = (schema: z.ZodNumber) =>
  z.preprocess((value) => (typeof value === "string" && value.trim() !== "" ? Number(value) : value), schema);

export const staffRecordIdSchema = z
  .string()
  .trim()
  .refine((value) => isValidObjectId(value), { message: "ID tidak valid." });

export const staffManualAttendanceSchema = z.object({
  teacherId: staffRecordIdSchema,
  date: z.string().trim().refine((value) => isDateKey(value), { message: "Format tanggal tidak valid." }),
  notes: z
    .string()
    .trim()
    .max(MANUAL_STAFF_ATTENDANCE.MAX_NOTE_LENGTH, `Keterangan maksimal ${MANUAL_STAFF_ATTENDANCE.MAX_NOTE_LENGTH} karakter.`)
    .nullish()
    .transform((value) => value || null),
});
export type StaffManualAttendanceInput = z.infer<typeof staffManualAttendanceSchema>;

export const staffAttendancePeriodSchema = z.object({
  month: numberLike(z.number().int().min(1).max(12)),
  year: numberLike(
    z.number().int().min(STAFF_ATTENDANCE_ADMIN_LIMIT.MIN_YEAR).max(STAFF_ATTENDANCE_ADMIN_LIMIT.MAX_YEAR),
  ),
});