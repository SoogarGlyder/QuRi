import { z } from "zod";

import {
  TEACHER_RANK,
  USER_ROLE,
  USER_STATUS,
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

export const userStatusSchema = z.enum([USER_STATUS.ACTIVE, USER_STATUS.INACTIVE]);