import { AUTH_CONFIG } from "@/core/config/auth.const";
import {
  TEACHER_RANK,
  USER_ROLE,
  type TeacherRank,
} from "@/features/users/constants/users.const";

export const EFFECTIVE_ROLE = {
  ADMIN: "ADMIN",
  TEACHER: "TEACHER",
  STUDENT: "STUDENT",
} as const;
export type EffectiveRole = (typeof EFFECTIVE_ROLE)[keyof typeof EFFECTIVE_ROLE];

/**
 * Pengajar dengan rank ini mendapat akses setara admin.
 * Sumber tunggal: proxy dan guard.service harus memakai daftar ini.
 */
export const ELEVATED_TEACHER_RANKS: readonly TeacherRank[] = [
  TEACHER_RANK.ACADEMIC_STAFF,
  TEACHER_RANK.HOMEROOM,
];

const ROOT_PATH = "/";

export const PUBLIC_PATH_PREFIXES: readonly string[] = [
  "/demo",
  AUTH_CONFIG.LOGIN_PATH,
];

export interface RouteAccessRule {
  readonly pathPrefix: string;
  readonly allowedRoles: readonly EffectiveRole[];
}

/**
 * Urutan tidak penting; service mengurutkan berdasarkan prefix terpanjang.
 * Tambahkan aturan baru (mis. area khusus guru) di sini.
 */
export const ROUTE_ACCESS_RULES: readonly RouteAccessRule[] = [
  { pathPrefix: USER_ROLE.ADMIN.home, allowedRoles: [EFFECTIVE_ROLE.ADMIN] },
  {
    pathPrefix: ROOT_PATH,
    allowedRoles: [
      EFFECTIVE_ROLE.ADMIN,
      EFFECTIVE_ROLE.TEACHER,
      EFFECTIVE_ROLE.STUDENT,
    ],
  },
];

export const HOME_PATH_BY_ROLE: Readonly<Record<EffectiveRole, string>> = {
  [EFFECTIVE_ROLE.ADMIN]: USER_ROLE.ADMIN.home,
  [EFFECTIVE_ROLE.TEACHER]: USER_ROLE.TEACHER.home,
  [EFFECTIVE_ROLE.STUDENT]: USER_ROLE.STUDENT.home,
};