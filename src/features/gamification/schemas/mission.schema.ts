import { z } from "zod";

import { isMissionCode } from "@/features/gamification/services/mission-rules.service";

export const missionCodeSchema = z
  .string()
  .trim()
  .refine(isMissionCode, { message: "Kode misi tidak valid." });

export const storedMissionSchema = z.object({
  missionCode: missionCodeSchema,
  title: z.string(),
  target: z.number(),
  expBonus: z.number(),
  progress: z.number(),
  isCompleted: z.boolean(),
  isClaimed: z.boolean(),
});

export type StoredMission = z.infer<typeof storedMissionSchema>;