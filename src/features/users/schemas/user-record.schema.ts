import { z } from "zod";

import {
  optionalRankSchema,
  userRoleSchema,
  userStatusSchema,
} from "@/features/users/schemas/user-fields.schema";

/** Field yang diambil untuk daftar. WAJIB memuat setiap kunci schema (dijaga tes). */
export const TEACHER_LIST_FIELDS =
  "name role username phoneNumber teacherCode rank status branchCode participantId createdAt";
export const ADMIN_LIST_FIELDS = "name role username phoneNumber rank status branchCode";

/** Data otorisasi terbaru milik satu user, dibaca dari DB. */
export const authSnapshotSchema = z.object({
  role: userRoleSchema,
  rank: optionalRankSchema,
  status: userStatusSchema,
  branchCode: z.string().min(1),
  assignedClasses: z.array(z.string()).default([]),
  passwordChangedAt: z
    .date()
    .nullish()
    .transform((value) => value ?? undefined),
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

export const managedAccountSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  role: userRoleSchema,
  rank: optionalRankSchema,
  status: userStatusSchema,
  branchCode: z.string().min(1),
});
export type ManagedAccount = z.infer<typeof managedAccountSchema>;

export const teacherListItemSchema = managedAccountSchema.extend({
  username: z.string(),
  phoneNumber: z.string(),
  teacherCode: z
    .string()
    .nullish()
    .transform((value) => value ?? null),
  participantId: z.string().default(""),
  createdAt: z.date().optional(),
});
export type TeacherListItem = z.infer<typeof teacherListItemSchema>;

export const adminListItemSchema = managedAccountSchema.extend({
  username: z.string(),
  phoneNumber: z.string(),
});
export type AdminListItem = z.infer<typeof adminListItemSchema>;

export const studentProfileSchema = z.object({
  name: z.string(),
  studentClass: z
    .string()
    .nullish()
    .transform((value) => value ?? null),
});
export type StudentProfile = z.infer<typeof studentProfileSchema>;