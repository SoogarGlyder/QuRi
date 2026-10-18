import "server-only";
import mongoose from "mongoose";

import { connectToDatabase } from "@/core/infrastructure/database/mongodb";
import { createLogger } from "@/core/observability/logger";
import {
  SESSION_STATUS,
  SESSION_TYPE,
  type SessionType,
} from "@/features/attendance/constants/attendance.const";
import { splitLegacyStatus } from "@/features/attendance/services/legacy-status.service";
import StudySession from "@/features/attendance/study-session.model";
import TeacherAttendance from "@/features/attendance/teacher-attendance.model";
import type { DateRange } from "@/shared/utils/time.util";

const logger = createLogger("activity-report.repository");
const QUERY_SAFETY_LIMIT = 10_000;

/** Setiap kunci field di sini dijaga tes terhadap schema modelnya. */
export const SESSION_ROW_FIELDS =
  "studentId studentName sessionType subjectName startTime endTime status notes lateMinutes extraConsulMinutes testScore scheduleId companionTeacherId companionTeacherName";
export const CLASS_SESSION_FIELDS =
  "studentId studentName scheduleId subjectName startTime endTime extraConsulMinutes";
export const STAFF_ROW_FIELDS =
  "teacherId teacherName clockIn clockOut workDate totalExtraMinutesDaily";

export interface SessionRow {
  readonly id: string;
  readonly studentId: string;
  readonly studentName: string;
  readonly sessionType: SessionType;
  readonly subjectName: string | null;
  readonly startTime: Date;
  readonly endTime: Date | null;
  /** Status bersih: status lama berkurung ("sakit (demam)") dipecah sampai migrasi attendance 001 dijalankan. */
  readonly status: string;
  readonly notes: string | null;
  readonly lateMinutes: number;
  readonly extraConsulMinutes: number;
  readonly testScore: number | null;
  readonly scheduleId: string | null;
  readonly companionTeacherId: string | null;
  readonly companionTeacherName: string | null;
}

export interface ClassSessionRow {
  readonly id: string;
  readonly studentId: string;
  readonly studentName: string;
  readonly scheduleId: string | null;
  readonly subjectName: string | null;
  readonly startTime: Date;
  readonly endTime: Date | null;
  readonly extraConsulMinutes: number;
}

export interface StaffAttendanceRow {
  readonly id: string;
  readonly teacherId: string;
  readonly teacherName: string;
  readonly clockIn: Date;
  readonly clockOut: Date | null;
  readonly workDate: string | null;
  readonly totalExtraMinutesDaily: number;
}

export interface SessionRangeQuery {
  readonly studentIds: readonly string[];
  readonly branchCodes: readonly string[];
  readonly range: DateRange;
  readonly limit: number;
  readonly order: "newest_first" | "oldest_first";
  readonly excludeOngoing: boolean;
}

interface SessionDocument {
  readonly _id: mongoose.Types.ObjectId;
  readonly studentId: mongoose.Types.ObjectId;
  readonly studentName?: string;
  readonly sessionType: SessionType;
  readonly subjectName?: string | null;
  readonly startTime: Date;
  readonly endTime?: Date | null;
  readonly status: string;
  readonly notes?: string | null;
  readonly lateMinutes?: number;
  readonly extraConsulMinutes?: number;
  readonly testScore?: number | null;
  readonly scheduleId?: mongoose.Types.ObjectId | null;
  readonly companionTeacherId?: mongoose.Types.ObjectId | null;
  readonly companionTeacherName?: string | null;
}

interface ClassSessionDocument {
  readonly _id: mongoose.Types.ObjectId;
  readonly studentId: mongoose.Types.ObjectId;
  readonly studentName?: string;
  readonly scheduleId?: mongoose.Types.ObjectId | null;
  readonly subjectName?: string | null;
  readonly startTime: Date;
  readonly endTime?: Date | null;
  readonly extraConsulMinutes?: number;
}

interface StaffDocument {
  readonly _id: mongoose.Types.ObjectId;
  readonly teacherId: mongoose.Types.ObjectId;
  readonly teacherName: string;
  readonly clockIn: Date;
  readonly clockOut?: Date | null;
  readonly workDate?: string | null;
  readonly totalExtraMinutesDaily?: number;
}

function warnIfAtLimit(label: string, count: number): void {
  if (count >= QUERY_SAFETY_LIMIT) {
    logger.warn("A report query reached its safety limit; the result may be incomplete.", {
      label,
      limit: QUERY_SAFETY_LIMIT,
    });
  }
}

function toSessionRow(document: SessionDocument): SessionRow {
  const legacy = splitLegacyStatus(document.status);

  return {
    id: document._id.toString(),
    studentId: document.studentId.toString(),
    studentName: document.studentName ?? "",
    sessionType: document.sessionType,
    subjectName: document.subjectName ?? null,
    startTime: document.startTime,
    endTime: document.endTime ?? null,
    status: legacy?.status ?? document.status,
    notes: document.notes ?? legacy?.notes ?? null,
    lateMinutes: document.lateMinutes ?? 0,
    extraConsulMinutes: document.extraConsulMinutes ?? 0,
    testScore: document.testScore ?? null,
    scheduleId: document.scheduleId?.toString() ?? null,
    companionTeacherId: document.companionTeacherId?.toString() ?? null,
    companionTeacherName: document.companionTeacherName ?? null,
  };
}

function toClassSessionRow(document: ClassSessionDocument): ClassSessionRow {
  return {
    id: document._id.toString(),
    studentId: document.studentId.toString(),
    studentName: document.studentName ?? "",
    scheduleId: document.scheduleId?.toString() ?? null,
    subjectName: document.subjectName ?? null,
    startTime: document.startTime,
    endTime: document.endTime ?? null,
    extraConsulMinutes: document.extraConsulMinutes ?? 0,
  };
}

function toStaffRow(document: StaffDocument): StaffAttendanceRow {
  return {
    id: document._id.toString(),
    teacherId: document.teacherId.toString(),
    teacherName: document.teacherName,
    clockIn: document.clockIn,
    clockOut: document.clockOut ?? null,
    workDate: document.workDate ?? null,
    totalExtraMinutesDaily: document.totalExtraMinutesDaily ?? 0,
  };
}

/** `branchCodes` wajib: semua indeks sesi berawalan branchCode. Diambil `limit + 1` baris untuk mendeteksi pemotongan. */
export async function findSessionsInRange(
  query: SessionRangeQuery,
): Promise<{ readonly rows: readonly SessionRow[]; readonly isTruncated: boolean }> {
  if (query.studentIds.length === 0) return { rows: [], isTruncated: false };

  await connectToDatabase();

  const sessionDocuments: SessionDocument[] = await StudySession.find({
    branchCode: mongoose.trusted({ $in: [...query.branchCodes] }),
    studentId: mongoose.trusted({ $in: [...query.studentIds] }),
    startTime: mongoose.trusted({ $gte: query.range.start, $lte: query.range.end }),
    ...(query.excludeOngoing && {
      status: mongoose.trusted({ $ne: SESSION_STATUS.ONGOING.id }),
    }),
  })
    .select(SESSION_ROW_FIELDS)
    .sort({ startTime: query.order === "newest_first" ? -1 : 1 })
    .limit(query.limit + 1)
    .lean();

  return {
    rows: sessionDocuments.slice(0, query.limit).map(toSessionRow),
    isTruncated: sessionDocuments.length > query.limit,
  };
}

export async function findConsultationSessionsOfTeacher(input: {
  readonly teacherId: string;
  readonly branchCodes: readonly string[];
  readonly range: DateRange;
}): Promise<readonly SessionRow[]> {
  await connectToDatabase();

  const sessionDocuments: SessionDocument[] = await StudySession.find({
    branchCode: mongoose.trusted({ $in: [...input.branchCodes] }),
    companionTeacherId: input.teacherId,
    sessionType: SESSION_TYPE.CONSULTATION,
    status: SESSION_STATUS.COMPLETED.id,
    startTime: mongoose.trusted({ $gte: input.range.start, $lte: input.range.end }),
  })
    .select(SESSION_ROW_FIELDS)
    .sort({ startTime: 1 })
    .limit(QUERY_SAFETY_LIMIT)
    .lean();

  warnIfAtLimit("consultations of a teacher", sessionDocuments.length);

  return sessionDocuments.map(toSessionRow);
}

/** Sesi kelas selesai yang tertaut langsung ke jadwal-jadwal itu. */
export async function findLinkedClassSessions(input: {
  readonly scheduleIds: readonly string[];
  readonly branchCodes: readonly string[];
}): Promise<readonly ClassSessionRow[]> {
  if (input.scheduleIds.length === 0) return [];

  await connectToDatabase();

  const sessionDocuments: ClassSessionDocument[] = await StudySession.find({
    branchCode: mongoose.trusted({ $in: [...input.branchCodes] }),
    sessionType: SESSION_TYPE.CLASS,
    status: SESSION_STATUS.COMPLETED.id,
    scheduleId: mongoose.trusted({ $in: [...input.scheduleIds] }),
  })
    .select(CLASS_SESSION_FIELDS)
    .limit(QUERY_SAFETY_LIMIT)
    .lean();

  warnIfAtLimit("linked class sessions", sessionDocuments.length);

  return sessionDocuments.map(toClassSessionRow);
}

/** Sesi kelas selesai TANPA tautan jadwal (data lama atau absen manual lama) untuk mapel tertentu. */
export async function findUnlinkedClassSessions(input: {
  readonly branchCodes: readonly string[];
  readonly range: DateRange;
  readonly subjects: readonly string[];
}): Promise<readonly ClassSessionRow[]> {
  if (input.subjects.length === 0) return [];

  await connectToDatabase();

  const sessionDocuments: ClassSessionDocument[] = await StudySession.find({
    branchCode: mongoose.trusted({ $in: [...input.branchCodes] }),
    sessionType: SESSION_TYPE.CLASS,
    status: SESSION_STATUS.COMPLETED.id,
    scheduleId: null,
    startTime: mongoose.trusted({ $gte: input.range.start, $lte: input.range.end }),
    subjectName: mongoose.trusted({ $in: [...input.subjects] }),
  })
    .select(CLASS_SESSION_FIELDS)
    .limit(QUERY_SAFETY_LIMIT)
    .lean();

  warnIfAtLimit("unlinked class sessions", sessionDocuments.length);

  return sessionDocuments.map(toClassSessionRow);
}

/** Tanpa koordinat GPS: data lokasi tidak ikut ke dashboard maupun laporan. */
export async function findStaffAttendanceInRange(input: {
  readonly teacherId: string;
  readonly branchCodes: readonly string[];
  readonly range: DateRange;
  readonly order: "newest_first" | "oldest_first";
}): Promise<readonly StaffAttendanceRow[]> {
  await connectToDatabase();

  const staffDocuments: StaffDocument[] = await TeacherAttendance.find({
    branchCode: mongoose.trusted({ $in: [...input.branchCodes] }),
    teacherId: input.teacherId,
    clockIn: mongoose.trusted({ $gte: input.range.start, $lte: input.range.end }),
  })
    .select(STAFF_ROW_FIELDS)
    .sort({ clockIn: input.order === "newest_first" ? -1 : 1 })
    .limit(QUERY_SAFETY_LIMIT)
    .lean();

  warnIfAtLimit("staff attendance", staffDocuments.length);

  return staffDocuments.map(toStaffRow);
}