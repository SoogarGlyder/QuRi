import "server-only";

import { createLogger, serializeError } from "@/core/observability/logger";
import {
  renameCompanionTeacherInStudySessions,
  renameStudentInStudySessions,
  renameTeacherInAttendance,
} from "@/features/attendance";
import {
  buildCreatorDisplayName,
  renameCreatorInQuestionBanks,
  renameCreatorInQuizzes,
  renameStudentInQuizResults,
} from "@/features/cbt";
import { renameTeacherInSchedules } from "@/features/schedule";
import { USER_ROLE, type UserRole } from "@/features/users/constants/users.const";
import { isValidObjectId } from "@/shared/utils/validation.util";

const logger = createLogger("user-name-sync.service");

export interface UserNameChange {
  readonly userId: string;
  readonly newName: string;
  readonly role: UserRole;
}

export interface NameSyncReport {
  readonly targetCount: number;
  readonly failedTargets: readonly string[];
}

interface NameSyncTarget {
  readonly name: string;
  readonly run: (userId: string, newName: string) => Promise<number>;
  readonly formatName?: (role: UserRole, name: string) => string;
}

type TargetOutcome =
  | { readonly name: string; readonly status: "ok"; readonly modifiedCount: number }
  | { readonly name: string; readonly status: "failed"; readonly error: unknown };

const TEACHER_TARGETS: readonly NameSyncTarget[] = [
  { name: "schedule.teacher", run: renameTeacherInSchedules },
  { name: "teacher-attendance.teacher", run: renameTeacherInAttendance },
  { name: "study-session.companion-teacher", run: renameCompanionTeacherInStudySessions },
  { name: "question-bank.creator", run: renameCreatorInQuestionBanks, formatName: buildCreatorDisplayName },
  { name: "quiz.creator", run: renameCreatorInQuizzes, formatName: buildCreatorDisplayName },
];

const STUDENT_TARGETS: readonly NameSyncTarget[] = [
  { name: "study-session.student", run: renameStudentInStudySessions },
  { name: "quiz-result.student", run: renameStudentInQuizResults },
];

const NAME_SYNC_TARGETS: Readonly<Record<UserRole, readonly NameSyncTarget[]>> = {
  [USER_ROLE.STUDENT.id]: STUDENT_TARGETS,
  [USER_ROLE.TEACHER.id]: TEACHER_TARGETS,
  [USER_ROLE.ADMIN.id]: TEACHER_TARGETS,
};

/**
 * Menyalin nama baru ke data denormalisasi di fitur lain. Setiap target berdiri sendiri:
 * satu kegagalan tidak menghentikan yang lain. Operasinya idempoten (aman diulang),
 * jadi menyimpan ulang nama pengguna adalah cara memperbaiki target yang gagal.
 */
export async function syncUserName({
  userId,
  newName,
  role,
}: UserNameChange): Promise<NameSyncReport> {
  if (!isValidObjectId(userId) || newName.trim() === "") {
    logger.warn("Name sync skipped because of invalid input.", { userId, role });
    return { targetCount: 0, failedTargets: [] };
  }

  const targets = NAME_SYNC_TARGETS[role];

  const outcomes = await Promise.all(
    targets.map(async (target): Promise<TargetOutcome> => {
      try {
        return {
          name: target.name,
          status: "ok",
          modifiedCount: await target.run(userId, target.formatName?.(role, newName) ?? newName),
        };
      } catch (error) {
        return { name: target.name, status: "failed", error };
      }
    }),
  );

  const failedOutcomes = outcomes.flatMap((outcome) =>
    outcome.status === "failed" ? [outcome] : [],
  );

  if (failedOutcomes.length > 0) {
    logger.error("Some name sync targets failed. Saving the name again retries them.", {
      userId,
      role,
      failedTargets: failedOutcomes.map((outcome) => outcome.name),
      errors: failedOutcomes.map((outcome) => serializeError(outcome.error)),
    });
  } else {
    logger.info("Name sync finished.", { userId, role, targetCount: targets.length });
  }

  return {
    targetCount: targets.length,
    failedTargets: failedOutcomes.map((outcome) => outcome.name),
  };
}