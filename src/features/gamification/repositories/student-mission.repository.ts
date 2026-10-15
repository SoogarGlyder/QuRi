import "server-only";
import mongoose, { type ClientSession } from "mongoose";

import { connectToDatabase } from "@/core/infrastructure/database/mongodb";
import { createLogger } from "@/core/observability/logger";
import type { MissionCode } from "@/features/gamification/constants/gamification.const";
import {
  storedMissionSchema,
  type StoredMission,
} from "@/features/gamification/schemas/mission.schema";
import type { MissionClaimState } from "@/features/gamification/services/mission-claim-policy.service";
import StudentMission from "@/features/gamification/student-mission.model";
import type { MissionTemplate } from "@/features/gamification/types/mission.type";
import { timeUtil } from "@/shared/utils/time.util";

const logger = createLogger("student-mission.repository");

export interface MissionCompletion {
  readonly code: MissionCode;
  readonly target: number;
}

interface DayRequest {
  readonly studentId: string;
  readonly dateKey: string;
}

function toStoredEntry(template: MissionTemplate) {
  return {
    missionCode: template.missionCode,
    title: template.title,
    target: template.target,
    expBonus: template.expBonus,
    progress: 0,
    isCompleted: false,
    isClaimed: false,
    completedAt: null,
    claimedAt: null,
  };
}

/** Misi dengan data tak terbaca dilewati dan dicatat; satu entri rusak tidak boleh memblokir seluruh daftar. */
function parseStoredMissions(rawList: unknown): readonly StoredMission[] {
  if (!Array.isArray(rawList)) return [];

  return rawList.flatMap((rawMission: unknown) => {
    const parsedMission = storedMissionSchema.safeParse(rawMission);

    if (!parsedMission.success) {
      logger.warn("A stored mission is invalid and was skipped.", {
        invalidFields: parsedMission.error.issues.map((issue) => issue.path.map(String).join(".")),
      });
      return [];
    }

    return [parsedMission.data];
  });
}

/**
 * Upsert atomik: indeks unik {studentId, date} + `$setOnInsert` membuat pembuatan idempoten.
 * Pemanggil yang kalah balapan mendapat dokumen milik pemenang.
 */
export async function ensureDailyMissions(input: {
  readonly studentId: string;
  readonly branchCode: string;
  readonly dateKey: string;
  readonly missions: readonly MissionTemplate[];
}): Promise<readonly StoredMission[]> {
  await connectToDatabase();

  const document = await StudentMission.findOneAndUpdate(
    { studentId: input.studentId, date: timeUtil.parseJakartaDate(input.dateKey) },
    {
      $setOnInsert: {
        branchCode: input.branchCode,
        missionList: input.missions.map(toStoredEntry),
      },
    },
    { upsert: true, returnDocument: "after", projection: { missionList: 1 } },
  ).lean();

  return parseStoredMissions(document?.missionList);
}

/**
 * Atomik per misi: arrayFilters hanya menyentuh elemen yang belum selesai, jadi dua scan
 * bersamaan tidak saling menimpa. Mengembalikan jumlah dokumen yang benar-benar berubah.
 */
export async function completeMissions(
  input: DayRequest & {
    readonly missions: readonly MissionCompletion[];
    readonly completedAt: Date;
  },
): Promise<number> {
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
            "missionList.$[mission].completedAt": input.completedAt,
          },
        },
        arrayFilters: [{ "mission.missionCode": code, "mission.isCompleted": false }],
      },
    })),
  );

  return result.modifiedCount;
}

/**
 * Klaim kondisional: hanya cocok bila misi selesai DAN belum diklaim, jadi hanya satu pemanggil
 * yang menang. `mongoose.trusted` wajib karena sanitizeFilter aktif ($elemMatch dibungkus $eq tanpa itu).
 * Berjalan di dalam transaksi milik pemanggil, bersama penambahan EXP.
 */
export async function claimCompletedMission(
  input: DayRequest & {
    readonly missionCode: MissionCode;
    readonly claimedAt: Date;
    readonly session: ClientSession;
  },
): Promise<StoredMission | null> {
  const document = await StudentMission.findOneAndUpdate(
    {
      studentId: input.studentId,
      date: timeUtil.parseJakartaDate(input.dateKey),
      missionList: mongoose.trusted({
        $elemMatch: { missionCode: input.missionCode, isCompleted: true, isClaimed: false },
      }),
    },
    {
      $set: {
        "missionList.$.isClaimed": true,
        "missionList.$.claimedAt": input.claimedAt,
      },
    },
    { returnDocument: "after", session: input.session, projection: { missionList: 1 } },
  ).lean();
  if (document === null) return null;

  return (
    parseStoredMissions(document.missionList).find(
      ({ missionCode }) => missionCode === input.missionCode,
    ) ?? null
  );
}

export async function findMissionClaimState(
  input: DayRequest & { readonly missionCode: MissionCode },
): Promise<MissionClaimState | null> {
  await connectToDatabase();

  const document = await StudentMission.findOne({
    studentId: input.studentId,
    date: timeUtil.parseJakartaDate(input.dateKey),
  })
    .select("missionList")
    .lean();

  const mission = parseStoredMissions(document?.missionList).find(
    ({ missionCode }) => missionCode === input.missionCode,
  );

  return mission === undefined
    ? null
    : { isCompleted: mission.isCompleted, isClaimed: mission.isClaimed };
}