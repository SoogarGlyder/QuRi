import "server-only";

import {
  buildSessionBranchCodes,
  findConsultationSessionsOfTeacher,
  findStaffAttendanceInRange,
  type SessionRow,
} from "@/features/attendance";
import type { AuthContext } from "@/features/auth/services/guard.service";
import { toAttendanceEntry, toScheduleEntry } from "@/features/dashboard/mappers/entry.mapper";
import { summarizeConsultations } from "@/features/dashboard/services/consultation-stats.service";
import type {
  BriefConsultationDTO,
  TeacherAttendanceEntry,
  TeacherDashboardDataDTO,
} from "@/features/dashboard/types/dashboard.type";
import { findSchedulesOfTeacher } from "@/features/schedule";
import { findStudentSummaries, type StudentProfile } from "@/features/users";
import { timeUtil } from "@/shared/utils/time.util";

function toBriefConsultation(row: SessionRow, student: StudentProfile | undefined): BriefConsultationDTO {
  return {
    _id: row.id,
    subjectName: row.subjectName,
    startTime: row.startTime.toISOString(),
    endTime: row.endTime?.toISOString() ?? null,
    extraConsulMinutes: row.extraConsulMinutes,
    student: student === undefined ? null : { name: student.name, studentClass: student.studentClass },
  };
}

function findTodayAttendance(
  entries: readonly TeacherAttendanceEntry[],
  jakartaDateString: string,
): TeacherAttendanceEntry | null {
  return (
    entries.find((entry) => {
      if (entry.workDate) return entry.workDate === jakartaDateString;
      const parsedClockIn = new Date(entry.clockIn);
      return !Number.isNaN(parsedClockIn.getTime()) &&
        timeUtil.getJakartaDateString(parsedClockIn) === jakartaDateString;
    }) ?? null
  );
}

/** Periode staf: potongan tanggal 29 sampai 28 (zona Jakarta). Jadwal dicari lewat teacherId, bukan kode pengajar. */
export async function loadTeacherDashboard(
  teacher: AuthContext,
  now: Date = new Date(),
): Promise<TeacherDashboardDataDTO> {
  const range = timeUtil.getCutoffMonthRange(now);
  const branchCodes = buildSessionBranchCodes(teacher.branchCode);

  const [schedules, attendance, consultations] = await Promise.all([
    findSchedulesOfTeacher({ teacherId: teacher.userId, range, includeMedia: true }),
    findStaffAttendanceInRange({ teacherId: teacher.userId, branchCodes, range, order: "newest_first" }),
    findConsultationSessionsOfTeacher({ teacherId: teacher.userId, branchCodes, range }),
  ]);
  const students = await findStudentSummaries(consultations.map(({ studentId }) => studentId));

  const attendanceEntries = attendance.map(toAttendanceEntry);

  return {
    schedules: schedules.map(toScheduleEntry),
    attendance: attendanceEntries,
    todayAttendance: findTodayAttendance(attendanceEntries, timeUtil.getJakartaDateString(now)),
    consultationStats: summarizeConsultations(consultations),
    consultationHistory: consultations.map((row) => toBriefConsultation(row, students.get(row.studentId))),
  };
}