import "server-only";

import { buildSessionBranchCodes, findSessionsInRange } from "@/features/attendance";
import { SESSION_TYPE } from "@/features/attendance/constants/attendance.const";
import { buildBranchFilter } from "@/features/auth/services/access-policy.service";
import type { AuthContext } from "@/features/auth/services/guard.service";
import { toStudySessionEntry } from "@/features/dashboard";
import { REPORT_LIMIT } from "@/features/report/constants/report.const";
import { canViewStudentReport } from "@/features/report/services/report-access-policy.service";
import type {
  ReportRequest,
  StudentReportDTO,
  StudentReportSessionDTO,
} from "@/features/report/types/report.type";
import { findPersonLabels, findStudentReportProfile } from "@/features/users";
import { timeUtil } from "@/shared/utils/time.util";

export type StudentReportOutcome =
  | { readonly status: "ok"; readonly report: StudentReportDTO }
  | { readonly status: "not_found" | "denied" };

/** Bulan KALENDER (zona Jakarta), sesi yang sudah berakhir saja. Siswa cabang lain dijawab "tidak ditemukan". */
export async function loadStudentReport(
  actor: AuthContext,
  { id, month, year }: ReportRequest,
): Promise<StudentReportOutcome> {
  const profile = await findStudentReportProfile({
    studentId: id,
    branchFilter: buildBranchFilter(actor),
  });
  if (profile === null) return { status: "not_found" };
  if (!canViewStudentReport(actor, profile)) return { status: "denied" };

  const range = timeUtil.getStandardMonthRange(timeUtil.getMonthMidpoint(month, year));
  const { rows } = await findSessionsInRange({
    studentIds: [profile.id],
    branchCodes: buildSessionBranchCodes(profile.branchCode),
    range,
    limit: REPORT_LIMIT.MAX_STUDENT_SESSIONS,
    order: "oldest_first",
    excludeOngoing: true,
  });
  const companions = await findPersonLabels(
    rows.flatMap(({ companionTeacherId }) => (companionTeacherId === null ? [] : [companionTeacherId])),
  );

  const entries: readonly StudentReportSessionDTO[] = rows.map((row) => ({
    ...toStudySessionEntry(
      row,
      row.companionTeacherId === null ? undefined : companions.get(row.companionTeacherId),
    ),
    studentId: row.studentId,
  }));

  return {
    status: "ok",
    report: {
      profile: {
        name: profile.name,
        participantId: profile.participantId,
        studentIdNumber: profile.participantId,
        studentClass: profile.studentClass,
        branchCode: profile.branchCode,
        studyDays: profile.studyDays,
        classSchedule: profile.studyDays,
        sessionHour: profile.sessionHour,
        classTime: profile.sessionHour,
        totalExp: profile.totalExp,
        badgeCount: profile.badgeCount,
      },
      classes: entries.filter(({ sessionType }) => sessionType === SESSION_TYPE.CLASS),
      counseling: entries.filter(({ sessionType }) => sessionType === SESSION_TYPE.CONSULTATION),
    },
  };
}