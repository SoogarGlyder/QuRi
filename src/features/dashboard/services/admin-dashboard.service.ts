import "server-only";

import { createLogger } from "@/core/observability/logger";
import {
  findSessionsInRange,
  resolveSessionBranchCodes,
  type SessionRow,
} from "@/features/attendance";
import type { AuthContext } from "@/features/auth/services/guard.service";
import { DASHBOARD_LIMIT } from "@/features/dashboard/constants/dashboard.const";
import { resolveDashboardScope } from "@/features/dashboard/services/dashboard-scope.service";
import type {
  AdminDashboardDataDTO,
  AdminDashboardSessionDTO,
  AdminDashboardStudentDTO,
  AdminSessionStudentDTO,
} from "@/features/dashboard/types/dashboard.type";
import { ACADEMIC_PERIOD } from "@/features/learning/constants/academic.const";
import { findScheduleSummaries, type ScheduleSummary } from "@/features/schedule";
import {
  findPersonLabels,
  findStudentsForDashboard,
  type DashboardStudent,
  type PersonLabel,
} from "@/features/users";
import { timeUtil } from "@/shared/utils/time.util";

const logger = createLogger("admin-dashboard.service");

export interface AdminDashboardOptions {
  readonly from?: string | undefined;
  readonly to?: string | undefined;
}

function toSessionStudent(student: DashboardStudent): AdminSessionStudentDTO {
  return {
    _id: student.id,
    name: student.name,
    username: student.username,
    participantId: student.participantId,
    studentIdNumber: student.participantId,
    studentClass: student.studentClass ?? "",
    status: student.status,
  };
}

function toAdminStudent(student: DashboardStudent): AdminDashboardStudentDTO {
  return {
    ...toSessionStudent(student),
    phoneNumber: student.phoneNumber,
    createdAt: student.createdAt.toISOString(),
  };
}

function toAdminSession(
  row: SessionRow,
  student: DashboardStudent,
  companion: PersonLabel | undefined,
  schedule: ScheduleSummary | undefined,
): AdminDashboardSessionDTO {
  return {
    _id: row.id,
    studentId: toSessionStudent(student),
    sessionType: row.sessionType,
    subjectName: row.subjectName,
    startTime: row.startTime.toISOString(),
    endTime: row.endTime?.toISOString() ?? null,
    status: row.status,
    notes: row.notes,
    lateMinutes: row.lateMinutes,
    extraConsulMinutes: row.extraConsulMinutes,
    extraMinutes: row.extraConsulMinutes,
    testScore: row.testScore,
    companionTeacherId:
      row.companionTeacherId === null
        ? null
        : {
            _id: row.companionTeacherId,
            name: companion?.name ?? row.companionTeacherName ?? undefined,
            teacherCode: companion?.teacherCode ?? undefined,
          },
    scheduleId:
      row.scheduleId === null || schedule === undefined
        ? null
        : { _id: row.scheduleId, teacherName: schedule.teacherName, teacherCode: schedule.teacherCode },
  };
}

/**
 * Siswa dari `users`, sesi dari `attendance` (tanpa populate: nama dan kelas diambil dari daftar siswa).
 * Bawaan: seluruh tahun ajaran, dibatasi MAX_HISTORY_ITEMS baris terbaru dengan penanda `isTruncated`.
 */
export async function loadAdminDashboard(
  actor: AuthContext,
  options: AdminDashboardOptions = {},
): Promise<AdminDashboardDataDTO> {
  const scope = resolveDashboardScope(actor);
  const students = await findStudentsForDashboard({
    branchFilter: scope.branchFilter,
    classes: scope.classes,
  });
  if (students.length === 0) return { history: [], students: [], isTruncated: false };

  const range = timeUtil.getDateKeyRange(
    options.from ?? ACADEMIC_PERIOD.START,
    options.to ?? ACADEMIC_PERIOD.END,
  );
  const { rows, isTruncated } = await findSessionsInRange({
    studentIds: students.map(({ id }) => id),
    branchCodes: resolveSessionBranchCodes(scope.branchScope),
    range,
    limit: DASHBOARD_LIMIT.MAX_HISTORY_ITEMS,
    order: "newest_first",
    excludeOngoing: false,
  });

  if (isTruncated) {
    logger.warn("The admin dashboard history was truncated.", {
      actorId: actor.userId,
      limit: DASHBOARD_LIMIT.MAX_HISTORY_ITEMS,
    });
  }

  const [companions, schedules] = await Promise.all([
    findPersonLabels(rows.flatMap(({ companionTeacherId }) => (companionTeacherId === null ? [] : [companionTeacherId]))),
    findScheduleSummaries(rows.flatMap(({ scheduleId }) => (scheduleId === null ? [] : [scheduleId]))),
  ]);
  const studentById = new Map(students.map((student) => [student.id, student] as const));

  return {
    history: rows.flatMap((row) => {
      const student = studentById.get(row.studentId);
      if (student === undefined) return [];

      return [
        toAdminSession(
          row,
          student,
          row.companionTeacherId === null ? undefined : companions.get(row.companionTeacherId),
          row.scheduleId === null ? undefined : schedules.get(row.scheduleId),
        ),
      ];
    }),
    students: students.map(toAdminStudent),
    isTruncated,
  };
}