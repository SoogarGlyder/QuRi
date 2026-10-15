import "server-only";

import { connectToDatabase } from "@/core/infrastructure/database/mongodb";
import type { MissionCode } from "@/features/gamification/constants/gamification.const";
import StudentMission from "@/features/gamification/student-mission.model";
import { timeUtil } from "@/shared/utils/time.util";

export interface MissionCompletion {
  readonly code: MissionCode;
  readonly target: number;
}

/**
 * Atomik per misi: arrayFilters hanya menyentuh elemen yang belum selesai, jadi dua scan
 * bersamaan tidak saling menimpa. Mengembalikan jumlah misi yang benar-benar berubah.
 */
export async function completeMissions(input: {
  readonly studentId: string;
  readonly dateKey: string;
  readonly missions: readonly MissionCompletion[];
}): Promise<number> {
  if (input.missions.length === 0) return 0;

  await connectToDatabase();

  const date = timeUtil.parseJakartaDate(input.dateKey);
  const result = await StudentMission.bulkWrite(
    input.missions.map(({ code, target }) => ({
      updateOne: {
        filter: { studentId: input.studentId, date },
        update: {
          $set: {
            "missionList.$[mission].progress": target,
            "missionList.$[mission].isCompleted": true,
          },
        },
        arrayFilters: [{ "mission.missionCode": code, "mission.isCompleted": false }],
      },
    })),
  );

  return result.modifiedCount;
}