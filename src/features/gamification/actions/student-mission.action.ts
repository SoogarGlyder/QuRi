"use server";

import { revalidatePath } from "next/cache";

import {
  ERROR_CODE,
  responseUtil,
  type ApiResponse,
  type ErrorResponse,
} from "@/core/api/response.util";
import { createLogger, serializeError } from "@/core/observability/logger";
import { authorizeStudent } from "@/features/auth/services/guard.service";
import { getSession } from "@/features/auth/services/session.service";
import type { MissionCode } from "@/features/gamification/constants/gamification.const";
import {
  MISSION_CLAIM_REJECTION_MESSAGE,
  MISSION_MESSAGE,
} from "@/features/gamification/constants/mission-message.const";
import {
  missionCodeSchema,
  type StoredMission,
} from "@/features/gamification/schemas/mission.schema";
import { ensureDailyMissionsFor } from "@/features/gamification/services/daily-mission.service";
import { claimDailyMissionReward } from "@/features/gamification/services/mission-claim.service";
import { USER_ROLE } from "@/features/users/constants/users.const";
import { SYSTEM_MESSAGE } from "@/shared/constants/ui.const";
import { timeUtil } from "@/shared/utils/time.util";

const logger = createLogger("student-mission.action");

export interface MissionDTO {
  /** Sama dengan `missionCode`. Dipertahankan agar UI yang meneruskan `_id` ke klaim tetap bekerja. */
  readonly _id: MissionCode;
  readonly missionCode: MissionCode;
  readonly title: string;
  readonly target: number;
  readonly progress: number;
  readonly isCompleted: boolean;
  readonly isClaimed: boolean;
  readonly expBonus: number;
}

function toMissionDto(mission: StoredMission): MissionDTO {
  return {
    _id: mission.missionCode,
    missionCode: mission.missionCode,
    title: mission.title,
    target: mission.target,
    progress: mission.progress,
    isCompleted: mission.isCompleted,
    isClaimed: mission.isClaimed,
    expBonus: mission.expBonus,
  };
}

async function denyMissionAccess(): Promise<ErrorResponse> {
  const session = await getSession();

  return responseUtil.error(
    session ? SYSTEM_MESSAGE.ACCESS_DENIED : SYSTEM_MESSAGE.SESSION_EXPIRED,
    null,
    ERROR_CODE.FORBIDDEN,
  );
}

async function runMissionTask<T>(
  taskName: string,
  studentId: string,
  failureMessage: string,
  task: () => Promise<ApiResponse<T>>,
): Promise<ApiResponse<T>> {
  try {
    return await task();
  } catch (error: unknown) {
    logger.error(`Failed to ${taskName}.`, { studentId, error: serializeError(error) });
    return responseUtil.error(failureMessage, error);
  }
}

/** Memuat misi hari ini; dibuat otomatis bila belum ada (idempoten, aman untuk balapan). */
export async function loadDailyMissions(): Promise<ApiResponse<MissionDTO[] | null>> {
  const student = await authorizeStudent();
  if (!student) return denyMissionAccess();

  return runMissionTask(
    "load daily missions",
    student.userId,
    MISSION_MESSAGE.LOAD_FAILED,
    async (): Promise<ApiResponse<MissionDTO[] | null>> => {
      const missions = await ensureDailyMissionsFor({
        studentId: student.userId,
        branchCode: student.branchCode,
        dateKey: timeUtil.getJakartaDateString(),
      });

      return responseUtil.success(MISSION_MESSAGE.LOADED, missions.map(toMissionDto));
    },
  );
}

/** `missionCode` boleh diisi nilai `_id` dari MissionDTO. Hadiah hanya bisa diklaim pada hari yang sama. */
export async function claimMissionReward(
  missionCode: string,
): Promise<ApiResponse<MissionDTO | null>> {
  const student = await authorizeStudent();
  if (!student) return denyMissionAccess();

  const parsedCode = missionCodeSchema.safeParse(missionCode);
  if (!parsedCode.success) {
    return responseUtil.error(MISSION_MESSAGE.INVALID_MISSION, null, ERROR_CODE.VALIDATION_FAILED);
  }

  return runMissionTask(
    "claim a mission reward",
    student.userId,
    MISSION_MESSAGE.CLAIM_FAILED,
    async (): Promise<ApiResponse<MissionDTO | null>> => {
      const outcome = await claimDailyMissionReward({
        studentId: student.userId,
        missionCode: parsedCode.data,
      });

      if (outcome.status !== "claimed") {
        logger.info("Mission claim rejected.", {
          studentId: student.userId,
          missionCode: parsedCode.data,
          reason: outcome.status,
        });

        return responseUtil.error(
          MISSION_CLAIM_REJECTION_MESSAGE[outcome.status],
          null,
          outcome.status === "already_claimed" ? ERROR_CODE.DUPLICATE : null,
        );
      }

      logger.info("Mission reward claimed.", {
        studentId: student.userId,
        missionCode: outcome.mission.missionCode,
        expBonus: outcome.mission.expBonus,
      });
      revalidatePath(USER_ROLE.STUDENT.home);

      return responseUtil.success(
        MISSION_MESSAGE.CLAIMED(outcome.mission.expBonus),
        toMissionDto(outcome.mission),
      );
    },
  );
}