import type { MissionEntry } from "@/features/gamification";

export type { MissionEntry };

export interface UserLoginDTO {
  readonly _id: string;
  readonly name: string;
  readonly username: string;
  readonly participantId: string;
  /** @deprecated Gunakan participantId. */
  readonly studentIdNumber?: string | undefined;
  readonly phoneNumber: string;
  readonly studentClass: string | null;
  readonly teacherCode: string | null;
  readonly branchCode: string;
  readonly role: string;
  readonly rank: string | null;
  readonly totalExp: number;
  readonly badges: ReadonlyArray<{ readonly badgeId: string; readonly earnedAt: string }>;
  /** @deprecated Gunakan badges. */
  readonly badgeCollection?: ReadonlyArray<{ readonly badgeId: string; readonly dateEarned: string }> | undefined;
  readonly status: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CompactPopulatedTeacher {
  readonly _id?: string | undefined;
  readonly name?: string | undefined;
  readonly teacherCode?: string | undefined;
}

export interface StudySessionEntry {
  readonly _id: string;
  readonly scheduleId?: string | undefined;
  readonly sessionType: string;
  readonly status: string;
  readonly notes?: string | null | undefined;
  readonly subjectName?: string | null | undefined;
  readonly companionTeacherId?: string | CompactPopulatedTeacher | null | undefined;
  readonly startTime: string;
  readonly endTime?: string | null | undefined;
  readonly lateMinutes?: number | undefined;
  readonly extraConsulMinutes?: number | undefined;
  /** @deprecated Gunakan extraConsulMinutes. */
  readonly extraMinutes?: number | undefined;
  readonly testScore?: number | null | undefined;
}

export interface ScheduleEntry {
  readonly _id: string;
  readonly targetClass: string;
  readonly date: string;
  readonly subjectName: string;
  readonly teacherId: string | null;
  readonly teacherName?: string | undefined;
  readonly startTime: string;
  readonly endTime: string;
  readonly teacherCode?: string | null | undefined;
  readonly meetingNumber?: number | undefined;
  readonly chapter?: string | null | undefined;
  readonly subChapter?: string | null | undefined;
  readonly boardGallery?: readonly string[] | undefined;
  readonly groupPhoto?: string | null | undefined;
}

export interface MaterialEntry {
  readonly _id: string;
  readonly title: string;
  readonly url: string;
  readonly materialType: string;
}

export interface TeacherAttendanceEntry {
  readonly _id: string;
  readonly teacherName?: string | undefined;
  readonly workDate?: string | null | undefined;
  readonly clockIn: string;
  readonly clockOut?: string | null | undefined;
  readonly totalExtraMinutesDaily?: number | undefined;
  /** @deprecated Gunakan clockIn. */
  readonly clockInTime?: string | undefined;
  /** @deprecated Gunakan clockOut. */
  readonly clockOutTime?: string | null | undefined;
}

export interface StudentHistoryDTO {
  readonly _id: string;
  readonly name: string;
  readonly username: string;
  readonly participantId: string;
  /** @deprecated Gunakan participantId. */
  readonly studentIdNumber: string;
  readonly studentClass: string;
  readonly status: string;
}

export interface StudentDashboardDTO extends StudentHistoryDTO {
  readonly branchCode: string;
}

export interface AdminDashboardStudentDTO extends StudentHistoryDTO {
  readonly phoneNumber: string;
  readonly createdAt: string;
}

export interface AdminDashboardSessionDTO {
  readonly _id: string;
  readonly studentId: StudentHistoryDTO;
  readonly sessionType: string;
  readonly subjectName: string | null;
  readonly startTime: string;
  readonly endTime: string | null;
  readonly status: string;
  readonly notes: string | null;
  readonly lateMinutes: number;
  readonly extraConsulMinutes: number;
  /** @deprecated Gunakan extraConsulMinutes. */
  readonly extraMinutes: number;
  readonly testScore: number | null;
  readonly companionTeacherId: CompactPopulatedTeacher | null;
  readonly scheduleId: string | null;
}

export interface AdminDashboardDataDTO {
  readonly history: readonly AdminDashboardSessionDTO[];
  readonly students: readonly AdminDashboardStudentDTO[];
  /** `true` bila riwayat dipotong oleh batas jumlah baris; persempit lewat `from` dan `to`. */
  readonly isTruncated: boolean;
}

export interface StudentDashboardDataDTO {
  readonly history: readonly StudySessionEntry[];
  readonly schedule: readonly ScheduleEntry[];
  readonly todayMaterials: readonly MaterialEntry[];
  readonly missions: readonly MissionEntry[];
  /** Jam server saat data dibuat. Semua perhitungan "hari ini" di klien memakai nilai ini, bukan jam perangkat. */
  readonly generatedAt: string;
  /** Hari beruntun belajar menurut server (aturan yang sama dengan halaman statistik). */
  readonly streakDays: number;
}

export interface ConsultationStatsDTO {
  readonly totalSessions: number;
  readonly totalMinutes: number;
}

export interface BriefConsultationDTO {
  readonly _id: string;
  readonly subjectName: string | null;
  readonly startTime: string;
  readonly endTime: string | null;
  readonly extraConsulMinutes: number;
  readonly student: { readonly name: string; readonly studentClass: string | null } | null;
}

export interface TeacherDashboardDataDTO {
  readonly schedules: readonly ScheduleEntry[];
  readonly attendance: readonly TeacherAttendanceEntry[];
  /** Rekaman hari kerja ini (tanggal Jakarta, dihitung server). `clockOut` kosong berarti masih bekerja. */
  readonly todayAttendance: TeacherAttendanceEntry | null;
  readonly consultationStats: ConsultationStatsDTO;
  readonly consultationHistory: readonly BriefConsultationDTO[];
}
