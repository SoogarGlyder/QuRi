import "server-only";

import {
  buildSessionBranchCodes,
  findConsultationSessionsOfTeacher,
  findLinkedClassSessions,
  findStaffAttendanceInRange,
  findUnlinkedClassSessions,
  type ClassSessionRow,
  type SessionRow,
  type StaffAttendanceRow,
} from "@/features/attendance";
import { buildBranchFilter } from "@/features/auth/services/access-policy.service";
import type { AuthContext } from "@/features/auth/services/guard.service";
import {
  buildPayrollClasses,
  calculateExtraClass,
  type PayrollSession,
} from "@/features/report/services/payroll-calculator.service";
import { canViewTeacherPayroll } from "@/features/report/services/report-access-policy.service";
import type {
  PayrollAttendanceDTO,
  PayrollConsultationDTO,
  PayrollExtraStudentDTO,
  ReportRequest,
  ReportStudentRef,
  TeacherReportDTO,
} from "@/features/report/types/report.type";
import { findSchedulesOfTeacher } from "@/features/schedule";
import {
  findStudentSummaries,
  findTeacherReportProfile,
  type StudentProfile,
} from "@/features/users";
import { timeUtil } from "@/shared/utils/time.util";

export type TeacherReportOutcome =
  | { readonly status: "ok"; readonly report: TeacherReportDTO }
  | { readonly status: "not_found" | "denied" };

const UNKNOWN_STUDENT_NAME = "Siswa";

function toStudentRef(
  studentId: string,
  student: StudentProfile | undefined,
  storedName: string,
): ReportStudentRef {
  return {
    _id: studentId,
    name: student?.name ?? (storedName || UNKNOWN_STUDENT_NAME),
    studentClass: student?.studentClass ?? null,
  };
}

function toConsultationDto(row: SessionRow, student: StudentProfile | undefined): PayrollConsultationDTO {
  return {
    _id: row.id,
    studentId: toStudentRef(row.studentId, student, row.studentName),
    subjectName: row.subjectName,
    status: row.status,
    notes: row.notes,
    startTime: row.startTime.toISOString(),
    endTime: row.endTime?.toISOString() ?? null,
    lateMinutes: row.lateMinutes,
    extraConsulMinutes: row.extraConsulMinutes,
    extraMinutes: row.extraConsulMinutes,
  };
}

function toAttendanceDto(row: StaffAttendanceRow, teacherCode: string | null): PayrollAttendanceDTO {
  const clockIn = row.clockIn.toISOString();
  const clockOut = row.clockOut?.toISOString() ?? null;

  return {
    _id: row.id,
    teacherName: row.teacherName,
    teacherCode,
    workDate: row.workDate,
    clockIn,
    clockOut,
    clockInTime: clockIn,
    clockOutTime: clockOut,
    totalExtraMinutesDaily: row.totalExtraMinutesDaily,
  };
}

/**
 * Periode staf: potongan 29 sampai 28 (zona Jakarta). Aturan honor dipertahankan: kelas dihitung selesai
 * bila jurnal terisi, dan kelas tambahan = menit tambahan terbesar per jadwal.
 */
export async function loadTeacherReport(
  actor: AuthContext,
  { id, month, year }: ReportRequest,
): Promise<TeacherReportOutcome> {
  const profile = await findTeacherReportProfile({
    teacherId: id,
    branchFilter: buildBranchFilter(actor),
  });
  if (profile === null) return { status: "not_found" };
  if (!canViewTeacherPayroll(actor, profile)) return { status: "denied" };

  const range = timeUtil.getCutoffMonthRange(timeUtil.getMonthMidpoint(month, year));
  const branchCodes = buildSessionBranchCodes(profile.branchCode);
  const schedules = await findSchedulesOfTeacher({ teacherId: profile.id, range, includeMedia: false });
  const hasSchedules = schedules.length > 0;

  const [linked, unlinked, consultations, attendance] = await Promise.all([
    hasSchedules
      ? findLinkedClassSessions({ scheduleIds: schedules.map(({ id: scheduleId }) => scheduleId), branchCodes })
      : Promise.resolve<readonly ClassSessionRow[]>([]),
    hasSchedules
      ? findUnlinkedClassSessions({
          branchCodes,
          range,
          subjects: [...new Set(schedules.map(({ subjectName }) => subjectName))],
        })
      : Promise.resolve<readonly ClassSessionRow[]>([]),
    findConsultationSessionsOfTeacher({ teacherId: profile.id, branchCodes, range }),
    findStaffAttendanceInRange({ teacherId: profile.id, branchCodes, range, order: "oldest_first" }),
  ]);

  const students = await findStudentSummaries([
    ...new Set([
      ...unlinked.map(({ studentId }) => studentId),
      ...linked.filter(({ extraConsulMinutes }) => extraConsulMinutes > 0).map(({ studentId }) => studentId),
      ...consultations.map(({ studentId }) => studentId),
    ]),
  ]);

  const sessions: readonly PayrollSession[] = [...linked, ...unlinked].map((row) => ({
    ...row,
    studentClass: students.get(row.studentId)?.studentClass ?? null,
  }));
  const { extraBySchedule, extraSessions } = calculateExtraClass(
    schedules.map((schedule) => ({
      id: schedule.id,
      targetClass: schedule.targetClass,
      subjectName: schedule.subjectName,
      dateKey: timeUtil.getJakartaDateString(schedule.date),
    })),
    sessions,
  );
  const { classes, skipped } = buildPayrollClasses(schedules, extraBySchedule);

  const extraStudents: readonly PayrollExtraStudentDTO[] = extraSessions.map(({ session, scheduleId }) => ({
    _id: session.id,
    scheduleId,
    studentId: toStudentRef(session.studentId, students.get(session.studentId), session.studentName),
    subjectName: session.subjectName,
    startTime: session.startTime.toISOString(),
    endTime: session.endTime?.toISOString() ?? null,
    extraConsulMinutes: session.extraConsulMinutes,
    extraMinutes: session.extraConsulMinutes,
  }));

  return {
    status: "ok",
    report: {
      profile: {
        name: profile.name,
        participantId: profile.participantId,
        studentIdNumber: profile.participantId,
        teacherCode: profile.teacherCode ?? "-",
        rank: profile.rank,
        assignedClasses: profile.assignedClasses,
        homeroomClasses: profile.assignedClasses,
        branchCode: profile.branchCode,
      },
      classes,
      counseling: consultations.map((row) => toConsultationDto(row, students.get(row.studentId))),
      extraCounselingStudents: extraStudents,
      attendance: attendance.map((row) => toAttendanceDto(row, profile.teacherCode)),
      skippedSchedules: skipped,
    },
  };
}