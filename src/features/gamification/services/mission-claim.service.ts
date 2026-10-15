import "server-only";
import mongoose from "mongoose";

import { connectToDatabase } from "@/core/infrastructure/database/mongodb";
import type { MissionCode } from "@/features/gamification/constants/gamification.const";
import {
  claimCompletedMission,
  findMissionClaimState,
} from "@/features/gamification/repositories/student-mission.repository";
import type { StoredMission } from "@/features/gamification/schemas/mission.schema";
import {
  resolveClaimRejection,
  type ClaimRejection,
} from "@/features/gamification/services/mission-claim-policy.service";
import { incrementTotalExp } from "@/features/users";
import { timeUtil } from "@/shared/utils/time.util";

export type ClaimOutcome =
  | { readonly status: "claimed"; readonly mission: StoredMission }
  | { readonly status: ClaimRejection };

/**
 * Penanda klaim dan EXP ditulis dalam satu transaksi BERURUTAN (bukan Promise.all: driver tidak
 * mendukung operasi paralel pada satu transaksi). `connection.transaction` mengulang otomatis untuk
 * error transien dan membatalkan semuanya bila ada yang gagal. Hanya misi hari ini yang bisa diklaim.
 * Membutuhkan MongoDB replica set (Atlas sudah memenuhi).
 */
export async function claimDailyMissionReward(
  input: { readonly studentId: string; readonly missionCode: MissionCode },
  now: Date = new Date(),
): Promise<ClaimOutcome> {
  await connectToDatabase();

  const dateKey = timeUtil.getJakartaDateString(now);

  const claimedMission = await mongoose.connection.transaction(async (session) => {
    const mission = await claimCompletedMission({ ...input, dateKey, claimedAt: now, session });

    if (mission !== null) {
      await incrementTotalExp(input.studentId, mission.expBonus, session);
    }

    return mission;
  });

  if (claimedMission !== null) return { status: "claimed", mission: claimedMission };

  const state = await findMissionClaimState({ ...input, dateKey });

  return { status: resolveClaimRejection(state) };
}