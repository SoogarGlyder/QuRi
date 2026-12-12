// dashboard/utils/today-schedule.util.ts
import { timeUtil } from "@/shared/utils/time.util";

/** Jadwal pada hari tertentu (kunci "YYYY-MM-DD", zona Jakarta). */
export function selectSchedulesOfDay<T extends { readonly date: string }>(items: readonly T[], dayKey: string): readonly T[] {
  return items.filter((item) => timeUtil.getJakartaDateString(item.date) === dayKey);
}