"use server";

import {
  ERROR_CODE,
  responseUtil,
  type ApiResponse,
} from "@/core/api/response.util";
import { createLogger, serializeError } from "@/core/observability/logger";
import { authorizeUser } from "@/features/auth/services/guard.service";
import { getSession } from "@/features/auth/services/session.service";
import { STUDENT_STATS_MESSAGE } from "@/features/gamification/constants/student-stats-message.const";
import { loadStudentStats } from "@/features/gamification/services/student-stats.service";
import type {
  CategoryStats,
  StudentStats,
} from "@/features/gamification/types/student-stats.type";
import { SYSTEM_MESSAGE } from "@/shared/constants/ui.const";
import { isValidObjectId } from "@/shared/utils/validation.util";

const logger = createLogger("student-stats.action");

export type { CategoryStats, StudentStats };

export async function getStudentStats(
  studentId: string,
): Promise<ApiResponse<StudentStats | null>> {
  const viewer = await authorizeUser();

  if (!viewer) {
    const session = await getSession();
    return responseUtil.error(
      session ? SYSTEM_MESSAGE.ACCESS_DENIED : SYSTEM_MESSAGE.SESSION_EXPIRED,
      null,
      ERROR_CODE.FORBIDDEN,
    );
  }

  if (!isValidObjectId(studentId)) {
    return responseUtil.error(STUDENT_STATS_MESSAGE.INVALID_ID, null, ERROR_CODE.VALIDATION_FAILED);
  }

  try {
    const outcome = await loadStudentStats(viewer, studentId);

    switch (outcome.status) {
      case "forbidden":
        logger.warn("Student stats access denied.", { viewerId: viewer.userId, studentId });
        return responseUtil.error(SYSTEM_MESSAGE.ACCESS_DENIED, null, ERROR_CODE.FORBIDDEN);
      case "not_found":
        return responseUtil.error(STUDENT_STATS_MESSAGE.NOT_FOUND);
      case "ok":
        return responseUtil.success(STUDENT_STATS_MESSAGE.LOADED, outcome.data);
    }
  } catch (error: unknown) {
    logger.error("Failed to load student stats.", {
      viewerId: viewer.userId,
      studentId,
      error: serializeError(error),
    });
    return responseUtil.error(STUDENT_STATS_MESSAGE.LOAD_FAILED, error);
  }
}