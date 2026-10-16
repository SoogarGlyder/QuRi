import "server-only";
import mongoose, { ClientSession } from "mongoose";
import { connectToDatabase } from "@/core/infrastructure/database/mongodb";
import {
  SESSION_STATUS,
  SESSION_TYPE,
  type SessionStatusId,
} from "@/features/attendance/constants/attendance.const";
import { buildSessionBranchCodes } from "@/features/attendance/constants/legacy-data.const";
import StudySession from "@/features/attendance/study-session.model";
import type { DateRange } from "@/shared/utils/time.util";

export interface ScheduleSessionRow {
  readonly id: string;
  readonly studentId: string;
  /** Bisa masih berbentuk lama ("sakit (demam)") sebelum migrasi attendance 001 dijalankan. */
  readonly status: string;
  readonly startTime: Date;
  readonly endTime: Date | null;
  readonly lateMinutes: number;
  readonly extraConsulMinutes: number;
  readonly testScore: number | null;
  readonly notes: string | null;
  readonly earnedExp: number;
  /** `true` bila sesi tertaut ke jadwal ini lewat scheduleId; `false` bila hanya cocok lewat mapel dan hari. */
  readonly isLinked: boolean;
}

export interface SessionPatch {
  readonly sessionId: string;
  readonly studentId: string;
  /** Hanya diterapkan pada sesi yang tidak berjalan dan belum memberi EXP (dijaga di filter). */
  readonly status?: SessionStatusId | undefined;
  readonly notes?: string | null | undefined;
  readonly testScore?: number | null | undefined;
  readonly extraConsulMinutes?: number | undefined;
  readonly endTime?: Date | undefined;
}

function buildPatchSet(patch: SessionPatch): Record<string, unknown> {
  return {
    ...(patch.status !== undefined && { status: patch.status }),
    ...(patch.notes !== undefined && { notes: patch.notes }),
    ...(patch.testScore !== undefined && { testScore: patch.testScore }),
    ...(patch.extraConsulMinutes !== undefined && { extraConsulMinutes: patch.extraConsulMinutes }),
    ...(patch.endTime !== undefined && { endTime: patch.endTime }),
  };
}

/**
 * Sesi kelas milik siswa yang diberikan: yang tertaut ke jadwal ini, ATAU yang tidak tertaut
 * tetapi cocok mapel dan hari (data lama dan absen manual lama). Dua jadwal bermapel sama di hari
 * yang sama tidak saling mencuri sesi, karena sesi tertaut ke jadwal lain tidak ikut tercocokkan.
 */
export async function findSessionsForSchedule(input: {
  readonly scheduleId: string;
  readonly branchCode: string;
  readonly subjectName: string;
  readonly dayRange: DateRange;
  readonly studentIds: readonly string[];
}): Promise<readonly ScheduleSessionRow[]> {
  if (input.studentIds.length === 0) return [];

  await connectToDatabase();

  const sessionDocuments = await StudySession.find({
    branchCode: mongoose.trusted({ $in: [...buildSessionBranchCodes(input.branchCode)] }),
    studentId: mongoose.trusted({ $in: [...input.studentIds] }),
    sessionType: SESSION_TYPE.CLASS,
    $or: [
      { scheduleId: input.scheduleId },
      {
        scheduleId: null,
        subjectName: input.subjectName,
        startTime: mongoose.trusted({ $gte: input.dayRange.start, $lte: input.dayRange.end }),
      },
    ],
  })
    .select("studentId status startTime endTime lateMinutes extraConsulMinutes testScore notes earnedExp scheduleId")
    .lean();

  return sessionDocuments.map((sessionDocument) => ({
    id: sessionDocument._id.toString(),
    studentId: sessionDocument.studentId.toString(),
    status: sessionDocument.status,
    startTime: sessionDocument.startTime,
    endTime: sessionDocument.endTime ?? null,
    lateMinutes: sessionDocument.lateMinutes ?? 0,
    extraConsulMinutes: sessionDocument.extraConsulMinutes ?? 0,
    testScore: sessionDocument.testScore ?? null,
    notes: sessionDocument.notes ?? null,
    earnedExp: sessionDocument.earnedExp ?? 0,
    isLinked: sessionDocument.scheduleId !== null && sessionDocument.scheduleId !== undefined,
  }));
}

/** Mengembalikan jumlah sesi yang benar-benar berubah. Operasi dengan `status` dijaga secara atomik. */
export async function patchScheduleSessions(patches: readonly SessionPatch[]): Promise<number> {
  const operations = patches
    .filter((patch) => Object.keys(buildPatchSet(patch)).length > 0)
    .map((patch) => ({
      updateOne: {
        filter: {
          _id: new mongoose.Types.ObjectId(patch.sessionId),
          studentId: new mongoose.Types.ObjectId(patch.studentId),
          ...(patch.status !== undefined && {
            status: mongoose.trusted({ $ne: SESSION_STATUS.ONGOING.id }),
            earnedExp: mongoose.trusted({ $not: { $gt: 0 } }),
          }),
        },
        update: { $set: buildPatchSet(patch) },
      },
    }));
  if (operations.length === 0) return 0;

  await connectToDatabase();

  const result = await StudySession.bulkWrite(operations);

  return result.modifiedCount;
}

/** Hanya sesi yang tertaut langsung ke jadwal (scheduleId). */
export async function countSessionsOfSchedule(scheduleId: string): Promise<number> {
  await connectToDatabase();

  return StudySession.countDocuments({ scheduleId });
}

/** Siswa punya sesi `berjalan` atau `selesai` pada jadwal itu (syarat mengerjakan kuis kelas). */
export async function hasPresentSession(studentId: string, scheduleId: string): Promise<boolean> {
  await connectToDatabase();

  const presentSession = await StudySession.exists({
    studentId,
    scheduleId,
    status: mongoose.trusted({ $in: [SESSION_STATUS.ONGOING.id, SESSION_STATUS.COMPLETED.id] }),
  });

  return presentSession !== null;
}

export async function setScheduleTestScore(input: {
  readonly scheduleId: string;
  readonly studentId: string;
  readonly testScore: number | null;
  readonly session?: ClientSession;
}): Promise<void> {
  await connectToDatabase();

  await StudySession.updateOne(
    { scheduleId: input.scheduleId, studentId: input.studentId },
    { $set: { testScore: input.testScore } },
    input.session === undefined ? {} : { session: input.session },
  );
}