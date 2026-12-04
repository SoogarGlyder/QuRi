import "server-only";
import mongoose, { type ClientSession } from "mongoose";

import { connectToDatabase } from "@/core/infrastructure/database/mongodb";
import type { BranchFilter } from "@/features/auth/services/access-policy.service";
import Schedule from "@/features/schedule/schedule.model";
import type { DateRange } from "@/shared/utils/time.util";
import { isValidObjectId } from "@/shared/utils/validation.util";

export interface AttendanceSchedule {
  readonly id: string;
  readonly branchCode: string;
  readonly teacherId: string;
  readonly date: Date;
  readonly targetClass: string;
  readonly subjectName: string;
  readonly startTime: string;
  readonly endTime: string;
}

export interface ScheduleRecord extends AttendanceSchedule {
  readonly teacherName: string;
  readonly teacherCode: string;
  readonly meetingNumber: number;
  readonly chapter: string | null;
  readonly subChapter: string | null;
  readonly boardGallery: readonly string[];
  readonly groupPhoto: string | null;
}

export interface ScheduleChanges {
  readonly dateKey?: string;
  readonly subjectName?: string;
  readonly targetClass?: string;
  readonly startTime?: string;
  readonly endTime?: string;
  readonly teacher?: { readonly id: string; readonly name: string; readonly code: string };
}

export interface NewScheduleRecord {
  readonly branchCode: string;
  readonly teacherId: string;
  readonly teacherName: string;
  readonly teacherCode: string;
  readonly dateKey: string;
  readonly subjectName: string;
  readonly targetClass: string;
  readonly meetingNumber: number;
  readonly startTime: string;
  readonly endTime: string;
}

export interface JournalContentRecord {
  readonly chapter: string;
  readonly subChapter: string;
  readonly boardGallery: readonly string[];
  readonly groupPhoto: string | null;
}

export interface OverlapQuery {
  readonly scope:
    | { readonly branchCode: string; readonly targetClass: string }
    | { readonly teacherId: string };
  readonly dayRange: DateRange;
  readonly startTime: string;
  readonly endTime: string;
  readonly excludeScheduleId?: string | undefined;
}

interface ScheduleDocument {
  readonly _id: mongoose.Types.ObjectId;
  readonly branchCode: string;
  readonly teacherId: mongoose.Types.ObjectId;
  readonly teacherName: string;
  readonly teacherCode: string;
  readonly targetClass: string;
  readonly date: Date;
  readonly subjectName: string;
  readonly meetingNumber: number;
  readonly startTime: string;
  readonly endTime: string;
  readonly chapter?: string | null;
  readonly subChapter?: string | null;
  readonly boardGallery?: readonly string[];
  readonly groupPhoto?: string | null;
}

const OVERLAP_PROBE_LIMIT = 5;
const LIST_EXCLUDED_FIELDS = "-boardGallery -groupPhoto";
const MEDIA_EXCLUDED_FIELDS = "-boardGallery -groupPhoto";

/**
- Tanggal jadwal disimpan sebagai tengah malam UTC dari tanggal kalender (sama seperti data lama,
- yang menyimpan string "YYYY-MM-DD"). Semua pembacaan membandingkan lewat tanggal/rentang Jakarta,
- sehingga representasi tengah malam Jakarta juga tetap terbaca benar.
 */
function toScheduleDate(dateKey: string): Date {
  return new Date(`${dateKey}T00:00:00.000Z`);
}

function toScheduleRecord(document: ScheduleDocument): ScheduleRecord {
  return {
    id: document._id.toString(),
    branchCode: document.branchCode,
    teacherId: document.teacherId.toString(),
    teacherName: document.teacherName,
    teacherCode: document.teacherCode,
    date: document.date,
    targetClass: document.targetClass,
    subjectName: document.subjectName,
    meetingNumber: document.meetingNumber,
    startTime: document.startTime,
    endTime: document.endTime,
    chapter: document.chapter ?? null,
    subChapter: document.subChapter ?? null,
    boardGallery: document.boardGallery ?? [],
    groupPhoto: document.groupPhoto ?? null,
  };
}

function toScheduleDocument(input: NewScheduleRecord) {
  return {
    branchCode: input.branchCode,
    teacherId: new mongoose.Types.ObjectId(input.teacherId),
    teacherName: input.teacherName,
    teacherCode: input.teacherCode,
    date: toScheduleDate(input.dateKey),
    subjectName: input.subjectName,
    targetClass: input.targetClass,
    meetingNumber: input.meetingNumber,
    startTime: input.startTime,
    endTime: input.endTime,
  };
}

function buildScheduleSet(changes: ScheduleChanges): Record<string, unknown> {
  return {
    ...(changes.dateKey !== undefined && { date: toScheduleDate(changes.dateKey) }),
    ...(changes.subjectName !== undefined && { subjectName: changes.subjectName }),
    ...(changes.targetClass !== undefined && { targetClass: changes.targetClass }),
    ...(changes.startTime !== undefined && { startTime: changes.startTime }),
    ...(changes.endTime !== undefined && { endTime: changes.endTime }),
    ...(changes.teacher !== undefined && {
      teacherId: new mongoose.Types.ObjectId(changes.teacher.id),
      teacherName: changes.teacher.name,
      teacherCode: changes.teacher.code,
    }),
  };
}

export async function findScheduleForAttendance(
  scheduleId: string,
): Promise<AttendanceSchedule | null> {
  if (!isValidObjectId(scheduleId)) return null;

  await connectToDatabase();

  const scheduleDocument = await Schedule.findById(scheduleId)
    .select("branchCode teacherId date targetClass subjectName startTime endTime")
    .lean();

  if (!scheduleDocument) return null;

  return {
    id: scheduleDocument._id.toString(),
    branchCode: scheduleDocument.branchCode,
    teacherId: scheduleDocument.teacherId.toString(),
    date: scheduleDocument.date,
    targetClass: scheduleDocument.targetClass,
    subjectName: scheduleDocument.subjectName,
    startTime: scheduleDocument.startTime,
    endTime: scheduleDocument.endTime,
  };
}

export async function findScheduleById(scheduleId: string): Promise<ScheduleRecord | null> {
  if (!isValidObjectId(scheduleId)) return null;

  await connectToDatabase();

  const scheduleDocument = await Schedule.findById(scheduleId).lean();

  return scheduleDocument ? toScheduleRecord(scheduleDocument) : null;
}

/** Daftar jadwal tanpa foto (berat). Nama dan kode guru diambil dari salinan di jadwal, tanpa populate. */
export async function findSchedulesInRange(input: {
  readonly branchFilter: BranchFilter;
  readonly range: DateRange;
  readonly classes?: readonly string[] | undefined;
}): Promise<readonly ScheduleRecord[]> {
  await connectToDatabase();

  const scheduleDocuments = await Schedule.find({
    ...input.branchFilter,
    date: mongoose.trusted({ $gte: input.range.start, $lte: input.range.end }),
    ...(input.classes !== undefined && {
      targetClass: mongoose.trusted({ $in: [...input.classes] }),
    }),
  })
    .select(LIST_EXCLUDED_FIELDS)
    .sort({ date: 1, startTime: 1 })
    .lean();

  return scheduleDocuments.map(toScheduleRecord);
}

/** `includeMedia: false` membuang galeri dan foto kelompok (berat) untuk laporan dan penggajian. */
export async function findClassSchedulesInRange(input: {
  readonly branchCode: string;
  readonly targetClass: string;
  readonly range: DateRange;
  readonly includeMedia: boolean;
}): Promise<readonly ScheduleRecord[]> {
  await connectToDatabase();

  const query = Schedule.find({
    branchCode: input.branchCode,
    targetClass: input.targetClass,
    date: mongoose.trusted({ $gte: input.range.start, $lte: input.range.end }),
  }).sort({ date: 1, startTime: 1 });

  const scheduleDocuments = await (
    input.includeMedia ? query : query.select(MEDIA_EXCLUDED_FIELDS)
  ).lean();

  return scheduleDocuments.map(toScheduleRecord);
}

export async function findSchedulesOfTeacher(input: {
  readonly teacherId: string;
  readonly range: DateRange;
  readonly includeMedia: boolean;
}): Promise<readonly ScheduleRecord[]> {
  await connectToDatabase();

  const query = Schedule.find({
    teacherId: input.teacherId,
    date: mongoose.trusted({ $gte: input.range.start, $lte: input.range.end }),
  }).sort({ date: 1, startTime: 1 });

  const scheduleDocuments = await (
    input.includeMedia ? query : query.select(MEDIA_EXCLUDED_FIELDS)
  ).lean();

  return scheduleDocuments.map(toScheduleRecord);
}

export async function findOverlappingSchedules(
  query: OverlapQuery,
): Promise<readonly ScheduleRecord[]> {
  await connectToDatabase();

  const scheduleDocuments = await Schedule.find({
    ...("teacherId" in query.scope
      ? { teacherId: query.scope.teacherId }
      : { branchCode: query.scope.branchCode, targetClass: query.scope.targetClass }),
    date: mongoose.trusted({ $gte: query.dayRange.start, $lte: query.dayRange.end }),
    startTime: mongoose.trusted({ $lt: query.endTime }),
    endTime: mongoose.trusted({ $gt: query.startTime }),
    ...(query.excludeScheduleId !== undefined && {
      _id: mongoose.trusted({ $ne: query.excludeScheduleId }),
    }),
  })
    .select(LIST_EXCLUDED_FIELDS)
    .limit(OVERLAP_PROBE_LIMIT)
    .lean();

  return scheduleDocuments.map(toScheduleRecord);
}

export async function createScheduleRecord(input: NewScheduleRecord): Promise<{ readonly id: string }> {
  await connectToDatabase();

  const createdSchedule = await Schedule.create(toScheduleDocument(input));

  return { id: createdSchedule._id.toString() };
}

export async function createScheduleRecords(
  inputs: readonly NewScheduleRecord[],
  session?: ClientSession,
): Promise<number> {
  await connectToDatabase();

  const created = await Schedule.insertMany(
    inputs.map(toScheduleDocument),
    session === undefined ? {} : { session },
  );

  return created.length;
}

export async function updateScheduleRecord(
  scheduleId: string,
  branchCode: string,
  changes: ScheduleChanges,
): Promise<boolean> {
  await connectToDatabase();

  const result = await Schedule.updateOne(
    { _id: scheduleId, branchCode },
    { $set: buildScheduleSet(changes) },
    { runValidators: true },
  );

  return result.matchedCount > 0;
}

export async function deleteScheduleRecord(scheduleId: string, branchCode: string): Promise<boolean> {
  await connectToDatabase();

  const result = await Schedule.deleteOne({ _id: scheduleId, branchCode });

  return result.deletedCount > 0;
}

export async function saveScheduleJournalContent(
  scheduleId: string,
  branchCode: string,
  content: JournalContentRecord,
): Promise<boolean> {
  await connectToDatabase();

  const result = await Schedule.updateOne(
    { _id: scheduleId, branchCode },
    {
      $set: {
        chapter: content.chapter,
        subChapter: content.subChapter,
        boardGallery: [...content.boardGallery],
        groupPhoto: content.groupPhoto,
      },
    },
    { runValidators: true },
  );

  return result.matchedCount > 0;
}

export const SCHEDULE_SUMMARY_FIELDS = "subjectName chapter date teacherName teacherCode";

export interface ScheduleSummary {
  readonly subjectName: string;
  readonly chapter: string | null;
  readonly date: Date;
  readonly teacherName: string;
  readonly teacherCode: string;
}

export async function findScheduleSummaries(
  scheduleIds: readonly string[],
): Promise<ReadonlyMap<string, ScheduleSummary>> {
  const validIds = [...new Set(scheduleIds.filter((id) => isValidObjectId(id)))];
  if (validIds.length === 0) return new Map();

  await connectToDatabase();

  const scheduleDocuments = await Schedule.find({ _id: mongoose.trusted({ $in: validIds }) })
    .select(SCHEDULE_SUMMARY_FIELDS)
    .lean();

  return new Map(
    scheduleDocuments.map((scheduleDocument) => [
      scheduleDocument._id.toString(),
      {
        subjectName: scheduleDocument.subjectName,
        chapter: scheduleDocument.chapter ?? null,
        date: scheduleDocument.date,
        teacherName: scheduleDocument.teacherName,
        teacherCode: scheduleDocument.teacherCode,
      },
    ]),
  );
}