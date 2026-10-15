import "server-only";
import mongoose, { type PipelineStage } from "mongoose";
import { z } from "zod";

import { connectToDatabase } from "@/core/infrastructure/database/mongodb";
import {
  ATTENDANCE_CONFIG,
  SESSION_STATUS,
  SESSION_TYPE,
  type SessionType,
} from "@/features/attendance/constants/attendance.const";
import { buildSessionBranchCodes } from "@/features/attendance/constants/legacy-data.const";
import StudySession from "@/features/attendance/study-session.model";

const MILLISECONDS_PER_MINUTE = 60_000;
const DATE_KEY_FORMAT = "%Y-%m-%d";

const sessionTypeSchema = z.enum([SESSION_TYPE.CLASS, SESSION_TYPE.CONSULTATION]);

const studyStatsFacetSchema = z.object({
  categories: z.array(
    z.object({
      _id: sessionTypeSchema,
      totalMinutes: z.number(),
      sessionCount: z.number().int(),
    }),
  ),
  studiedDates: z.array(z.object({ _id: z.string() })),
});

const DURATION_MINUTES_EXPRESSION = {
  $divide: [
    { $subtract: [{ $ifNull: ["$endTime", "$startTime"] }, "$startTime"] },
    MILLISECONDS_PER_MINUTE,
  ],
};

const SESSION_MINUTES_EXPRESSION = {
  $add: [
    DURATION_MINUTES_EXPRESSION,
    { $ifNull: ["$extraConsulMinutes", 0] },
  ],
};

export interface CompletedStudyStatsQuery {
  /** Wajib: semua indeks StudySession diawali branchCode. */
  readonly branchCode: string;
  readonly studentId: string;
  /** Tanggal studi hanya dikembalikan sejak waktu ini (batas jendela streak). */
  readonly studiedDatesSince: Date;
  readonly timeZone: string;
}

export interface CompletedStudyStats {
  readonly categories: readonly {
    readonly sessionType: SessionType;
    readonly totalMinutes: number;
    readonly sessionCount: number;
  }[];
  /** Kunci tanggal "YYYY-MM-DD" (zona query) yang punya minimal satu sesi selesai. */
  readonly studiedDateKeys: readonly string[];
}

/** Satu pemindaian lewat indeks { branchCode, studentId, status, startTime }. */
export async function findCompletedStudyStats({
  branchCode,
  studentId,
  studiedDatesSince,
  timeZone,
}: CompletedStudyStatsQuery): Promise<CompletedStudyStats> {
  await connectToDatabase();

  const pipeline: PipelineStage[] = [
    {
      $match: {
        branchCode: { $in: [...buildSessionBranchCodes(branchCode)] },
        studentId: new mongoose.Types.ObjectId(studentId),
        status: SESSION_STATUS.COMPLETED.id,
      },
    },
    {
      $facet: {
        categories: [
          {
            $group: {
              _id: "$sessionType",
              totalMinutes: { $sum: SESSION_MINUTES_EXPRESSION },
              sessionCount: { $sum: 1 },
            },
          },
        ],
        studiedDates: [
          {
            $match: {
              startTime: { $gte: studiedDatesSince },
              $expr: { $gte: [DURATION_MINUTES_EXPRESSION, ATTENDANCE_CONFIG.MIN_VALID_STUDY_MINUTES] },
            },
          },
          {
            $group: {
              _id: { $dateToString: { format: DATE_KEY_FORMAT, date: "$startTime", timezone: timeZone } },
            },
          },
        ],
      },
    },
  ];

  const rawResults = await StudySession.aggregate<unknown>(pipeline);
  const facet = studyStatsFacetSchema.parse(rawResults[0]);

  return {
    categories: facet.categories.map(({ _id, totalMinutes, sessionCount }) => ({
      sessionType: _id,
      totalMinutes,
      sessionCount,
    })),
    studiedDateKeys: facet.studiedDates.map(({ _id }) => _id),
  };
}
