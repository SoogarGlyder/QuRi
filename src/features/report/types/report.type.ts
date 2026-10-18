import type { StudySessionEntry } from "@/features/dashboard";

export interface ReportRequest {
  readonly id: string;
  readonly month: number;
  readonly year: number;
}

export interface StudentReportProfileDTO {
  readonly name: string;
  readonly participantId: string;
  /** @deprecated Gunakan participantId. */
  readonly studentIdNumber: string;
  readonly studentClass: string | null;
  readonly branchCode: string;
  readonly studyDays: string | null;
  /** @deprecated Gunakan studyDays. */
  readonly classSchedule: string | null;
  readonly sessionHour: string | null;
  /** @deprecated Gunakan sessionHour. */
  readonly classTime: string | null;
  readonly totalExp: number;
  readonly badgeCount: number;
}

export type StudentReportSessionDTO = StudySessionEntry & { readonly studentId: string };

export interface StudentReportDTO {
  readonly profile: StudentReportProfileDTO;
  readonly classes: readonly StudentReportSessionDTO[];
  readonly counseling: readonly StudentReportSessionDTO[];
}

export interface ReportStudentRef {
  readonly _id: string;
  readonly name: string;
  readonly studentClass: string | null;
}

export interface PayrollClassDTO {
  readonly _id: string;
  readonly targetClass: string;
  readonly date: string;
  readonly subjectName: string;
  readonly meetingNumber: number;
  readonly teacherId: string;
  readonly teacherName: string;
  readonly teacherCode: string;
  readonly chapter: string | null;
  readonly subChapter: string | null;
  /** "selesai" bila jurnal terisi, selain itu "BELUM". */
  readonly status: string;
  readonly startTime: string;
  /** Hanya terisi bila jurnal terisi (aturan honor). */
  readonly endTime: string | null;
  readonly extraMinutes: number;
}

export interface PayrollConsultationDTO {
  readonly _id: string;
  readonly studentId: ReportStudentRef;
  readonly subjectName: string | null;
  readonly status: string;
  readonly notes: string | null;
  readonly startTime: string;
  readonly endTime: string | null;
  readonly lateMinutes: number;
  readonly extraConsulMinutes: number;
  /** @deprecated Gunakan extraConsulMinutes. */
  readonly extraMinutes: number;
}

export interface PayrollExtraStudentDTO {
  readonly _id: string;
  readonly scheduleId: string;
  readonly studentId: ReportStudentRef;
  readonly subjectName: string | null;
  readonly startTime: string;
  readonly endTime: string | null;
  readonly extraConsulMinutes: number;
  /** @deprecated Gunakan extraConsulMinutes. */
  readonly extraMinutes: number;
}

export interface PayrollAttendanceDTO {
  readonly _id: string;
  readonly teacherName: string;
  readonly teacherCode: string | null;
  readonly workDate: string | null;
  readonly clockIn: string;
  /** `null` = belum clock-out; durasi TIDAK dihitung sampai saat ekspor. */
  readonly clockOut: string | null;
  /** @deprecated Gunakan clockIn. */
  readonly clockInTime: string;
  /** @deprecated Gunakan clockOut. */
  readonly clockOutTime: string | null;
  readonly totalExtraMinutesDaily: number;
}

export interface TeacherReportProfileDTO {
  readonly name: string;
  readonly participantId: string;
  /** @deprecated Gunakan participantId. */
  readonly studentIdNumber: string;
  readonly teacherCode: string;
  readonly rank: string;
  readonly assignedClasses: readonly string[];
  /** @deprecated Gunakan assignedClasses. */
  readonly homeroomClasses: readonly string[];
  readonly branchCode: string;
}

export interface SkippedPayrollSchedule {
  readonly scheduleId: string;
  readonly reason: "INVALID_TIME";
}

export interface TeacherReportDTO {
  readonly profile: TeacherReportProfileDTO;
  readonly classes: readonly PayrollClassDTO[];
  readonly counseling: readonly PayrollConsultationDTO[];
  readonly extraCounselingStudents: readonly PayrollExtraStudentDTO[];
  readonly attendance: readonly PayrollAttendanceDTO[];
  /** Jadwal berjam tidak valid dilewati dan dilaporkan di sini (sebelumnya satu jadwal buruk menggagalkan seluruh rekap). */
  readonly skippedSchedules: readonly SkippedPayrollSchedule[];
}