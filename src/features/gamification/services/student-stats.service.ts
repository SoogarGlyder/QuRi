import "server-only";

import { findCompletedStudyStats } from "@/features/attendance";
import {
  buildBranchFilter,
  canViewAdminArea,
} from "@/features/auth/services/access-policy.service";
import type { AuthContext } from "@/features/auth/services/guard.service";
import { GAMIFICATION } from "@/features/gamification/constants/gamification.const";
import { calculateStreak } from "@/features/gamification/services/streak.service";
import type { StudentStats } from "@/features/gamification/types/student-stats.type";
import {
  ACADEMIC_PERIOD,
  IMPORTANT_EVENTS,
} from "@/features/learning/constants/academic.const";
import { findAccountInScope } from "@/features/users";
import { USER_ROLE } from "@/features/users/constants/users.const";
import { addDaysToDateKey } from "@/shared/utils/date-key.util";
import { timeUtil } from "@/shared/utils/time.util";

type StatsViewer = Pick<AuthContext, "userId" | "role" | "rank">;

export type StudentStatsOutcome =
  | { readonly status: "ok"; readonly data: StudentStats }
  | { readonly status: "forbidden" }
  | { readonly status: "not_found" };

/** Pemilik, atau admin viewer (Admin, Homeroom, Academic Staff). Cakupan cabang dicek terpisah. */
export function canViewStudentStats(viewer: StatsViewer, studentId: string): boolean {
  return viewer.userId === studentId || canViewAdminArea(viewer);
}

export async function loadStudentStats(
  viewer: AuthContext,
  studentId: string,
  now: Date = new Date(),
): Promise<StudentStatsOutcome> {
  if (!canViewStudentStats(viewer, studentId)) return { status: "forbidden" };

  // Siswa di luar cabang dan siswa yang tidak ada menghasilkan jawaban yang sama (tanpa enumerasi).
  const student =
    viewer.userId === studentId
      ? { branchCode: viewer.branchCode }
      : await findAccountInScope(
          { role: USER_ROLE.STUDENT.id, branchFilter: buildBranchFilter(viewer) },
          studentId,
        );
  if (student === null) return { status: "not_found" };

  const { MAX_STREAK_DAYS, STREAK_FREE_DAY } = GAMIFICATION.STREAK;
  const todayDateKey = timeUtil.getJakartaDateString(now);
  const windowStartDateKey = addDaysToDateKey(todayDateKey, -(MAX_STREAK_DAYS - 1));

  const studyStats = await findCompletedStudyStats({
    branchCode: student.branchCode,
    studentId,
    studiedDatesSince: timeUtil.parseJakartaDate(windowStartDateKey),
    timeZone: ACADEMIC_PERIOD.TIMEZONE,
  });

  return {
    status: "ok",
    data: {
      stats: studyStats.categories.map(({ sessionType, totalMinutes, sessionCount }) => ({
        _id: sessionType,
        totalMinutes,
        sessionCount,
      })),
      streak: calculateStreak({
        studiedDateKeys: new Set(studyStats.studiedDateKeys),
        holidayDateKeys: new Set<string>(IMPORTANT_EVENTS.HOLIDAYS),
        todayDateKey,
        maxDays: MAX_STREAK_DAYS,
        freeWeekday: STREAK_FREE_DAY,
      }),
    },
  };
}