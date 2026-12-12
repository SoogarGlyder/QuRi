// dashboard/services/today-attendance.service.ts
import type { TeacherAttendanceEntry } from "@/features/dashboard/types/dashboard.type";
import { timeUtil } from "@/shared/utils/time.util";

/** Rekaman lama tanpa `workDate` dinilai dari jam masuk (zona Jakarta). */
export function findTodayAttendance(
  entries: readonly TeacherAttendanceEntry[],
  todayKey: string,
): TeacherAttendanceEntry | null {
  return (
    entries.find((entry) => (entry.workDate ?? timeUtil.getJakartaDateString(entry.clockIn)) === todayKey) ?? null
  );
}