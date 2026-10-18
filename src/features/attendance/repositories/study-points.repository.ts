import "server-only";
import mongoose from "mongoose";
import { z } from "zod";

import { connectToDatabase } from "@/core/infrastructure/database/mongodb";
import { createLogger } from "@/core/observability/logger";
import {
  buildStudyPointsPipeline,
  type StudyPointsQuery,
} from "@/features/attendance/repositories/study-points.pipeline";
import StudySession from "@/features/attendance/study-session.model";

const logger = createLogger("study-points.repository");

const studyPointsRowSchema = z.object({
  _id: z.instanceof(mongoose.Types.ObjectId),
  totalMinutes: z.number(),
});

export interface StudyPointsRow {
  readonly studentId: string;
  readonly totalMinutes: number;
}

/** Peringkat poin dedikasi untuk siswa yang diberikan, sudah terurut dan dibatasi `limit`. */
export async function findStudyPointsRanking(
  query: StudyPointsQuery,
): Promise<readonly StudyPointsRow[]> {
  if (query.studentIds.length === 0) return [];

  await connectToDatabase();

  const rawRows = await StudySession.aggregate<unknown>(buildStudyPointsPipeline(query));

  return rawRows.flatMap((rawRow) => {
    const parsedRow = studyPointsRowSchema.safeParse(rawRow);

    if (!parsedRow.success) {
      logger.error("A study points row is invalid and was skipped.", {
        invalidFields: parsedRow.error.issues.map((issue) => issue.path.map(String).join(".")),
      });
      return [];
    }

    return [{ studentId: parsedRow.data._id.toString(), totalMinutes: parsedRow.data.totalMinutes }];
  });
}