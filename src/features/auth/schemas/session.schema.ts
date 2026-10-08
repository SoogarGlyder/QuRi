import { z } from "zod";

import {
  TEACHER_RANK,
  USER_ROLE,
} from "@/features/users/constants/users.const";

export const userRoleSchema = z.enum([
  USER_ROLE.STUDENT.id,
  USER_ROLE.ADMIN.id,
  USER_ROLE.TEACHER.id,
]);

export const teacherRankSchema = z.enum([
  TEACHER_RANK.FREELANCE,
  TEACHER_RANK.FULL_TIME,
  TEACHER_RANK.HOMEROOM,
  TEACHER_RANK.ACADEMIC_STAFF,
]);

export const optionalRankSchema = teacherRankSchema
  .nullish()
  .transform((value) => value ?? undefined);

/**
 * Klaim di dalam JWT. Hanya untuk keputusan murah (redirect di proxy, identitas userId).
 * Keputusan otorisasi Server Action memakai data terbaru dari DB lewat guard.service.
 */
export const sessionPayloadSchema = z.object({
  userId: z.string().min(1),
  role: userRoleSchema,
  rank: optionalRankSchema,
  branchCode: z.string().min(1),
});

export type SessionPayload = z.infer<typeof sessionPayloadSchema>;