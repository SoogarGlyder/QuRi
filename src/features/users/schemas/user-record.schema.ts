import { z } from "zod";

import {
  optionalRankSchema,
  userRoleSchema,
  userStatusSchema,
} from "@/features/users/schemas/user-fields.schema";

/** Data otorisasi terbaru milik satu user, dibaca dari DB. */
export const authSnapshotSchema = z.object({
  role: userRoleSchema,
  rank: optionalRankSchema,
  status: userStatusSchema,
  branchCode: z.string().min(1),
  assignedClasses: z.array(z.string()).default([]),
});
export type AuthSnapshot = z.infer<typeof authSnapshotSchema>;

/** Kandidat akun untuk proses login (membawa hash password). */
export const loginCandidateSchema = z.object({
  id: z.string().min(1),
  role: userRoleSchema,
  rank: optionalRankSchema,
  status: userStatusSchema,
  branchCode: z.string().min(1),
  passwordHash: z.string().min(1),
});
export type LoginCandidate = z.infer<typeof loginCandidateSchema>;