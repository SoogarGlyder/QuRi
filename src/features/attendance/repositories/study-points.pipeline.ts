import mongoose, { type PipelineStage } from "mongoose";

import {
  SESSION_STATUS,
  SESSION_TYPE,
} from "@/features/attendance/constants/attendance.const";
import { buildSessionBranchCodes } from "@/features/attendance/constants/legacy-data.const";
import { BRANCH_ID } from "@/features/users/constants/branch.const";
import type { DateRange } from "@/shared/utils/time.util";

const MILLISECONDS_PER_MINUTE = 60_000;

export type StudyPointsBranchScope =
  | { readonly kind: "all" }
  | { readonly kind: "branch"; readonly branchCode: string };

export interface StudyPointsQuery {
  readonly studentIds: readonly string[];
  readonly branchScope: StudyPointsBranchScope;
  readonly range: DateRange;
  readonly limit: number;
}

/**
 * Poin dedikasi satu sesi, dalam menit: durasi konsultasi + menit tambahan − menit terlambat.
 * `endTime` kosong dianggap sama dengan `startTime` (durasi 0). Tanpa itu, $subtract menghasilkan
 * null dan $add membuat SELURUH poin sesi itu null.
 * Setiap "$field" di sini WAJIB path yang ada di schema StudySession (dijaga tes).
 */
export const SESSION_POINTS_EXPRESSION = {
  $add: [
    {
      $cond: [
        { $eq: ["$sessionType", SESSION_TYPE.CONSULTATION] },
        {
          $divide: [
            { $subtract: [{ $ifNull: ["$endTime", "$startTime"] }, "$startTime"] },
            MILLISECONDS_PER_MINUTE,
          ],
        },
        0,
      ],
    },
    { $ifNull: ["$extraConsulMinutes", 0] },
    { $multiply: [{ $ifNull: ["$lateMinutes", 0] }, -1] },
  ],
};

/**
 * Semua cabang (super admin): daftar cabang yang sah, supaya indeks berawalan branchCode tetap
 * terpakai. Satu cabang: cabang itu ditambah cabang bawaan lama (sesi lama tersimpan sebagai pusat).
 */
export function resolveStudyPointsBranchCodes(scope: StudyPointsBranchScope): readonly string[] {
  return scope.kind === "all" ? Object.values(BRANCH_ID) : buildSessionBranchCodes(scope.branchCode);
}

export function buildStudyPointsPipeline(query: StudyPointsQuery): PipelineStage[] {
  return [
    {
      $match: {
        branchCode: { $in: [...resolveStudyPointsBranchCodes(query.branchScope)] },
        studentId: { $in: query.studentIds.map((id) => new mongoose.Types.ObjectId(id)) },
        status: SESSION_STATUS.COMPLETED.id,
        startTime: { $gte: query.range.start, $lte: query.range.end },
      },
    },
    { $group: { _id: "$studentId", totalPoints: { $sum: SESSION_POINTS_EXPRESSION } } },
    // Menit dibulatkan ke bawah SEBELUM filter dan urutan, agar urutan seri sama dengan angka tampil.
    { $set: { totalMinutes: { $floor: "$totalPoints" } } },
    { $match: { totalMinutes: { $gt: 0 } } },
    { $sort: { totalMinutes: -1, _id: 1 } },
    { $limit: query.limit },
  ];
}