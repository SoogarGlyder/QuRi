import "server-only";

import type { ClassScheduleContext } from "@/features/cbt/services/quiz-access-policy.service";
import { findScheduleForAttendance } from "@/features/schedule";
import { timeUtil } from "@/shared/utils/time.util";

export async function loadClassScheduleContext(
  scheduleId: string | null,
): Promise<ClassScheduleContext | null> {
  if (scheduleId === null) return null;

  const schedule = await findScheduleForAttendance(scheduleId);
  if (schedule === null) return null;

  return {
    targetClass: schedule.targetClass,
    dateKey: timeUtil.getJakartaDateString(schedule.date),
    branchCode: schedule.branchCode,
  };
}