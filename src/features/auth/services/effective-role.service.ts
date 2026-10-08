import {
  EFFECTIVE_ROLE,
  ELEVATED_TEACHER_RANKS,
  type EffectiveRole,
} from "@/features/auth/constants/access-policy.const";
import {
  USER_ROLE,
  type TeacherRank,
  type UserRole,
} from "@/features/users/constants/users.const";

export interface RoleSubject {
  readonly role: UserRole;
  readonly rank?: TeacherRank | undefined;
}

export function resolveEffectiveRole({
  role,
  rank,
}: RoleSubject): EffectiveRole {
  switch (role) {
    case USER_ROLE.ADMIN.id:
      return EFFECTIVE_ROLE.ADMIN;
    case USER_ROLE.STUDENT.id:
      return EFFECTIVE_ROLE.STUDENT;
    case USER_ROLE.TEACHER.id:
      return rank !== undefined && ELEVATED_TEACHER_RANKS.includes(rank)
        ? EFFECTIVE_ROLE.ADMIN
        : EFFECTIVE_ROLE.TEACHER;
  }
}