import { z } from "zod";

import {
  optionalRankSchema,
  userRoleSchema,
} from "@/features/auth/schemas/session.schema";
import { USER_STATUS } from "@/features/users/constants/users.const";

/** Data otorisasi terbaru milik satu user, dibaca dari DB. */
export const authSnapshotSchema = z.object({
  role: userRoleSchema,
  rank: optionalRankSchema,
  status: z.enum([USER_STATUS.ACTIVE, USER_STATUS.INACTIVE]),
  branchCode: z.string().min(1),
  assignedClasses: z.array(z.string()).default([]),
});

export type AuthSnapshot = z.infer<typeof authSnapshotSchema>;