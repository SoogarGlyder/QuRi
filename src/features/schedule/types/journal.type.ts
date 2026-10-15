export type JournalSkipReason =
  | "NOT_IN_CLASS"
  | "DUPLICATE_ENTRY"
  | "UNKNOWN_SESSION"
  | "STATUS_LOCKED";

export interface JournalStudentData {
  readonly studentId: string;
  readonly name: string;
  readonly participantId: string;
  readonly sessionId: string | null;
  /** Status bersih (tanpa catatan). "belum absen" bila siswa belum punya sesi. */
  readonly attendanceStatus: string;
  readonly notes?: string;
  readonly startTime?: Date | null;
  readonly endTime?: Date | null;
  readonly lateMinutes?: number;
  readonly extraConsulMinutes?: number;
  readonly testScore: number | string;
}

export interface JournalScheduleDto {
  readonly _id: string;
  readonly branchCode: string;
  readonly targetClass: string;
  readonly date: Date;
  readonly subjectName: string;
  readonly meetingNumber: number;
  readonly teacherId: string;
  readonly teacherName: string;
  readonly teacherCode: string;
  readonly startTime: string;
  readonly endTime: string;
  readonly chapter: string | null;
  readonly subChapter: string | null;
  readonly boardGallery: readonly string[];
  readonly groupPhoto: string | null;
}

export interface JournalDetail {
  readonly schedule: JournalScheduleDto;
  readonly studentData: readonly JournalStudentData[];
}

export interface JournalSaveResult {
  readonly updatedCount: number;
  readonly createdCount: number;
  readonly skipped: readonly {
    readonly studentId: string | null;
    readonly reason: JournalSkipReason;
  }[];
}