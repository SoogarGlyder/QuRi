import "server-only";

import { serialize } from "@/core/api/response.util";
import { createLogger, serializeError } from "@/core/observability/logger";
import { buildSessionBranchCodes, findSessionsInRange } from "@/features/attendance";
import type { AuthContext } from "@/features/auth/services/guard.service";
import { DASHBOARD_LIMIT } from "@/features/dashboard/constants/dashboard.const";
import { toScheduleEntry, toStudySessionEntry } from "@/features/dashboard/mappers/entry.mapper";
import type {
  MaterialEntry,
  MissionEntry,
  StudentDashboardDataDTO,
} from "@/features/dashboard/types/dashboard.type";
import { ensureDailyMissionsFor, toMissionEntry } from "@/features/gamification";
import { loadStudentStats } from "@/features/gamification/server";
import { getStudentLearningMaterials } from "@/features/learning/learning-material.action";
import { findClassSchedulesInRange, type ScheduleRecord } from "@/features/schedule";
import { findPersonLabels, findStudentProfileById } from "@/features/users";
import { timeUtil } from "@/shared/utils/time.util";

const logger = createLogger("student-dashboard.service");
const MATERIAL_TEXT_FIELDS = ["_id", "title", "url", "materialType"] as const;

export type StudentDashboardOutcome =
  | { readonly status: "ok"; readonly data: StudentDashboardDataDTO }
  | { readonly status: "not_found" };

function isMaterialEntry(value: unknown): value is MaterialEntry {
  return (
    typeof value === "object" &&
    value !== null &&
    MATERIAL_TEXT_FIELDS.every((field) => typeof Reflect.get(value, field) === "string")
  );
}

/** Kegagalan materi atau misi tidak boleh mengosongkan seluruh dashboard. */
async function loadTodayMaterials(): Promise<readonly MaterialEntry[]> {
  try {
    const response = await getStudentLearningMaterials();
    const serialized: unknown = response.ok ? serialize(response.data) : null;

    return Array.isArray(serialized) ? serialized.filter(isMaterialEntry) : [];
  } catch (error) {
    logger.error("Failed to load the study materials of the dashboard.", { error: serializeError(error) });
    return [];
  }
}

async function loadMissionEntries(student: AuthContext, now: Date): Promise<readonly MissionEntry[]> {
  try {
    const missions = await ensureDailyMissionsFor({
      studentId: student.userId,
      branchCode: student.branchCode,
      dateKey: timeUtil.getJakartaDateString(now),
    });

    return missions.map(toMissionEntry);
  } catch (error) {
    logger.error("Failed to load the daily missions of the dashboard.", { error: serializeError(error) });
    return [];
  }
}

async function loadStreakDays(student: AuthContext, now: Date): Promise<number> {
  try {
    const outcome = await loadStudentStats(student, student.userId, now);

    return outcome.status === "ok" ? outcome.data.streak : 0;
  } catch (error) {
    logger.error("Failed to load the streak of the dashboard.", { error: serializeError(error) });
    return 0;
  }
}

/** Bulan KALENDER (zona Jakarta). Jadwal hanya dari cabang dan kelas siswa itu. */
export async function loadStudentDashboard(
  student: AuthContext,
  now: Date = new Date(),
): Promise<StudentDashboardOutcome> {
  const profile = await findStudentProfileById(student.userId);
  if (profile === null) return { status: "not_found" };

  const range = timeUtil.getStandardMonthRange(now);
  const [sessions, schedules, materials, missions, streakDays] = await Promise.all([
    findSessionsInRange({
      studentIds: [student.userId],
      branchCodes: buildSessionBranchCodes(student.branchCode),
      range,
      limit: DASHBOARD_LIMIT.MAX_STUDENT_HISTORY_ITEMS,
      order: "newest_first",
      excludeOngoing: false,
    }),
    profile.studentClass === null
      ? Promise.resolve<readonly ScheduleRecord[]>([])
      : findClassSchedulesInRange({
          branchCode: student.branchCode,
          targetClass: profile.studentClass,
          range,
          includeMedia: true,
        }),
    loadTodayMaterials(),
    loadMissionEntries(student, now),
    loadStreakDays(student, now),
  ]);

  const companions = await findPersonLabels(
    sessions.rows.flatMap(({ companionTeacherId }) => (companionTeacherId === null ? [] : [companionTeacherId])),
  );

  return {
    status: "ok",
    data: {
      history: sessions.rows.map((row) =>
        toStudySessionEntry(
          row,
          row.companionTeacherId === null ? undefined : companions.get(row.companionTeacherId),
        ),
      ),
      schedule: schedules.map(toScheduleEntry),
      todayMaterials: materials,
      missions,
      generatedAt: now.toISOString(),
      streakDays,
    },
  };
}
