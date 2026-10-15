import "server-only";
import mongoose from "mongoose";
import { z } from "zod";

import { isDuplicateKeyError } from "@/core/errors/error.util";
import { connectToDatabase } from "@/core/infrastructure/database/mongodb";
import {
  SESSION_STATUS,
  SESSION_TYPE,
  type SessionStatusId,
  type SessionType,
} from "@/features/attendance/constants/attendance.const";
import StudySession from "@/features/attendance/study-session.model";
import type { DateRange } from "@/shared/utils/time.util";
import { isValidObjectId } from "@/shared/utils/validation.util";

export interface StoredSession {
  readonly id: string;
  readonly studentId: string;
  readonly sessionType: SessionType;
  readonly status: SessionStatusId;
  readonly startTime: Date;
}

interface SessionDocument {
  readonly _id: mongoose.Types.ObjectId;
  readonly studentId: mongoose.Types.ObjectId;
  readonly sessionType: SessionType;
  readonly status: SessionStatusId;
  readonly startTime: Date;
}

export type CreateSessionResult =
  | { readonly status: "created"; readonly id: string }
  | { readonly status: "duplicate" };

export interface NewClassSession {
  readonly branchCode: string;
  readonly studentId: string;
  readonly studentName: string;
  readonly scheduleId: string;
  readonly subjectName: string;
  readonly lateMinutes: number;
  readonly startTime: Date;
}

export interface NewConsultationSession {
  readonly branchCode: string;
  readonly studentId: string;
  readonly studentName: string;
  readonly subjectName: string;
  readonly companionTeacherId: string | null;
  readonly companionTeacherName: string | null;
  readonly startTime: Date;
}

export interface SessionTransition {
  readonly status: SessionStatusId;
  readonly endTime: Date;
  readonly earnedExp?: number | undefined;
  readonly notes?: string | undefined;
}

export interface ManualAttendanceRecord {
  readonly branchCode: string;
  readonly studentId: string;
  readonly studentName: string;
  readonly scheduleId: string;
  readonly subjectName: string;
  readonly startTime: Date;
  readonly endTime: Date;
  readonly status: SessionStatusId;
  readonly notes: string | null;
  readonly testScore?: number | null | undefined;
}

export interface ConsultationHistoryQuery {
  readonly teacherId: string;
  readonly branchCodes: readonly string[];
  readonly range: DateRange;
  readonly skip: number;
  readonly limit: number;
}

export interface ConsultationHistoryRow {
  readonly id: string;
  readonly studentId: string;
  readonly studentName: string;
  readonly status: SessionStatusId;
  readonly startTime: Date;
  readonly endTime: Date | null;
  readonly subjectName: string | null;
}

const totalsSchema = z.array(z.object({ total: z.number() }));

function toObjectId(id: string): mongoose.Types.ObjectId {
  return new mongoose.Types.ObjectId(id);
}

function toStoredSession(document: SessionDocument): StoredSession {
  return {
    id: document._id.toString(),
    studentId: document.studentId.toString(),
    sessionType: document.sessionType,
    status: document.status,
    startTime: document.startTime,
  };
}

/** Menutup sesi berjalan yang dimulai sebelum `before` sebagai PENALTY (tanpa EXP, tanpa kredit streak). */
export async function closeStaleOngoingSessions(input: {
  readonly studentId: string;
  readonly branchCodes: readonly string[];
  readonly before: Date;
  readonly note: string;
}): Promise<number> {
  await connectToDatabase();

  const staleSessions = await StudySession.find({
    studentId: input.studentId,
    branchCode: mongoose.trusted({ $in: [...input.branchCodes] }),
    status: SESSION_STATUS.ONGOING.id,
    startTime: mongoose.trusted({ $lt: input.before }),
  })
    .select("startTime")
    .lean();

  const results = await Promise.all(
    staleSessions.map(({ _id, startTime }) =>
      StudySession.updateOne(
        { _id, status: SESSION_STATUS.ONGOING.id },
        {
          $set: {
            status: SESSION_STATUS.PENALTY.id,
            endTime: startTime,
            notes: input.note,
            earnedExp: 0,
          },
        },
      ),
    ),
  );

  return results.reduce((total, result) => total + result.modifiedCount, 0);
}

export async function findClassSession(
  studentId: string,
  scheduleId: string,
): Promise<StoredSession | null> {
  await connectToDatabase();

  const sessionDocument = await StudySession.findOne({ studentId, scheduleId })
    .select("studentId sessionType status startTime")
    .lean();

  return sessionDocument ? toStoredSession(sessionDocument) : null;
}

export async function findOngoingConsultation(studentId: string): Promise<StoredSession | null> {
  await connectToDatabase();

  const sessionDocument = await StudySession.findOne({
    studentId,
    sessionType: SESSION_TYPE.CONSULTATION,
    status: SESSION_STATUS.ONGOING.id,
  })
    .select("studentId sessionType status startTime")
    .lean();

  return sessionDocument ? toStoredSession(sessionDocument) : null;
}

export async function findSessionById(sessionId: string): Promise<StoredSession | null> {
  if (!isValidObjectId(sessionId)) return null;

  await connectToDatabase();

  const sessionDocument = await StudySession.findById(sessionId)
    .select("studentId sessionType status startTime")
    .lean();

  return sessionDocument ? toStoredSession(sessionDocument) : null;
}

export async function createClassSession(input: NewClassSession): Promise<CreateSessionResult> {
  await connectToDatabase();

  try {
    const createdSession = await StudySession.create({
      branchCode: input.branchCode,
      studentId: toObjectId(input.studentId),
      studentName: input.studentName,
      sessionType: SESSION_TYPE.CLASS,
      subjectName: input.subjectName,
      scheduleId: toObjectId(input.scheduleId),
      lateMinutes: input.lateMinutes,
      status: SESSION_STATUS.ONGOING.id,
      startTime: input.startTime,
    });

    return { status: "created", id: createdSession._id.toString() };
  } catch (error) {
    if (isDuplicateKeyError(error)) return { status: "duplicate" };
    throw error;
  }
}

export async function createConsultationSession(
  input: NewConsultationSession,
): Promise<CreateSessionResult> {
  await connectToDatabase();

  try {
    const createdSession = await StudySession.create({
      branchCode: input.branchCode,
      studentId: toObjectId(input.studentId),
      studentName: input.studentName,
      sessionType: SESSION_TYPE.CONSULTATION,
      subjectName: input.subjectName,
      companionTeacherId:
        input.companionTeacherId === null ? null : toObjectId(input.companionTeacherId),
      companionTeacherName: input.companionTeacherName,
      status: SESSION_STATUS.ONGOING.id,
      startTime: input.startTime,
    });

    return { status: "created", id: createdSession._id.toString() };
  } catch (error) {
    if (isDuplicateKeyError(error)) return { status: "duplicate" };
    throw error;
  }
}

/**
 * Satu-satunya jalan menutup sesi. Filter `status: berjalan` membuat transisi atomik:
 * hanya SATU pemanggil yang mendapat `true`, dan hanya dia yang berhak memberi EXP.
 */
export async function transitionOngoingSession(
  sessionId: string,
  studentId: string,
  transition: SessionTransition,
): Promise<boolean> {
  await connectToDatabase();

  const result = await StudySession.updateOne(
    { _id: sessionId, studentId, status: SESSION_STATUS.ONGOING.id },
    {
      $set: {
        status: transition.status,
        endTime: transition.endTime,
        ...(transition.earnedExp !== undefined && { earnedExp: transition.earnedExp }),
        ...(transition.notes !== undefined && { notes: transition.notes }),
      },
    },
    { runValidators: true },
  );

  return result.modifiedCount === 1;
}

export async function sumConsultationExpOfDay(input: {
  readonly studentId: string;
  readonly branchCodes: readonly string[];
  readonly range: DateRange;
}): Promise<number> {
  await connectToDatabase();

  const rawTotals = await StudySession.aggregate<unknown>([
    {
      $match: {
        branchCode: { $in: [...input.branchCodes] },
        studentId: toObjectId(input.studentId),
        sessionType: SESSION_TYPE.CONSULTATION,
        startTime: { $gte: input.range.start, $lte: input.range.end },
      },
    },
    { $group: { _id: null, total: { $sum: "$earnedExp" } } },
  ]);

  return totalsSchema.parse(rawTotals)[0]?.total ?? 0;
}

/** Satu catatan per (siswa, jadwal). Balapan upsert ditangani dengan satu percobaan ulang. */
export async function upsertManualAttendance(
  record: ManualAttendanceRecord,
): Promise<{ readonly wasCreated: boolean }> {
  await connectToDatabase();

  const runUpsert = () =>
    StudySession.updateOne(
      { studentId: record.studentId, scheduleId: record.scheduleId },
      {
        $set: {
          status: record.status,
          endTime: record.endTime,
          notes: record.notes,
          ...(record.testScore !== undefined && { testScore: record.testScore }),
        },
        $setOnInsert: {
          branchCode: record.branchCode,
          studentName: record.studentName,
          sessionType: SESSION_TYPE.CLASS,
          subjectName: record.subjectName,
          startTime: record.startTime,
          lateMinutes: 0,
        },
      },
      { upsert: true, runValidators: true },
    );

  try {
    const result = await runUpsert();
    return { wasCreated: result.upsertedCount > 0 };
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;

    await runUpsert();
    return { wasCreated: false };
  }
}

export async function findConsultationHistoryPage(
  query: ConsultationHistoryQuery,
): Promise<{ readonly rows: readonly ConsultationHistoryRow[]; readonly totalCount: number }> {
  await connectToDatabase();

  const filter = {
    branchCode: mongoose.trusted({ $in: [...query.branchCodes] }),
    companionTeacherId: query.teacherId,
    sessionType: SESSION_TYPE.CONSULTATION,
    startTime: mongoose.trusted({ $gte: query.range.start, $lte: query.range.end }),
  };

  const [sessionDocuments, totalCount] = await Promise.all([
    StudySession.find(filter)
      .select("studentId studentName status startTime endTime subjectName")
      .sort({ startTime: -1 })
      .skip(query.skip)
      .limit(query.limit)
      .lean(),
    StudySession.countDocuments(filter),
  ]);

  return {
    rows: sessionDocuments.map((sessionDocument) => ({
      id: sessionDocument._id.toString(),
      studentId: sessionDocument.studentId.toString(),
      studentName: sessionDocument.studentName,
      status: sessionDocument.status,
      startTime: sessionDocument.startTime,
      endTime: sessionDocument.endTime ?? null,
      subjectName: sessionDocument.subjectName ?? null,
    })),
    totalCount,
  };
}

export async function countDistinctConsultationSubjectsOfDay(input: {
  readonly studentId: string;
  readonly branchCodes: readonly string[];
  readonly range: DateRange;
}): Promise<number> {
  await connectToDatabase();

  const rawTotals = await StudySession.aggregate<unknown>([
    {
      $match: {
        branchCode: { $in: [...input.branchCodes] },
        studentId: toObjectId(input.studentId),
        sessionType: SESSION_TYPE.CONSULTATION,
        status: SESSION_STATUS.COMPLETED.id,
        startTime: { $gte: input.range.start, $lte: input.range.end },
        subjectName: { $type: "string" },
      },
    },
    { $group: { _id: "$subjectName" } },
    { $count: "total" },
  ]);

  return totalsSchema.parse(rawTotals)[0]?.total ?? 0;
}