import { ATTENDANCE_CONFIG } from "@/features/attendance/constants/attendance.const";
import { calculateElapsedMinutes } from "@/features/attendance/services/scan-policy.service";

export interface StaffRecordState {
  readonly id: string;
  readonly clockIn: Date;
  readonly clockOut: Date | null;
}

export type StaffAction =
  | { readonly kind: "clock_in" }
  | { readonly kind: "clock_out"; readonly recordId: string; readonly workedMinutes: number }
  | { readonly kind: "already_clocked_out" }
  | { readonly kind: "too_soon" };

/**
 * Satu rekaman per hari kerja: scan pertama = Clock-In, scan berikutnya = Clock-Out (setelah
 * selang minimum, agar scan ganda tidak sengaja mengunci guru), lalu tidak ada aksi lagi.
 */
export function decideStaffAction(record: StaffRecordState | null, now: Date): StaffAction {
  if (record === null) return { kind: "clock_in" };
  if (record.clockOut !== null) return { kind: "already_clocked_out" };

  const workedMinutes = calculateElapsedMinutes(record.clockIn, now);

  return workedMinutes < ATTENDANCE_CONFIG.MIN_STAFF_SHIFT_MINUTES
    ? { kind: "too_soon" }
    : { kind: "clock_out", recordId: record.id, workedMinutes };
}