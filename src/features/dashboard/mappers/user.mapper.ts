// dashboard/mappers/user.mapper.ts
import type { UserLoginDTO } from "@/features/dashboard/types/dashboard.type";
import type { CurrentUserProfile } from "@/features/users";

export function toUserLoginDto(profile: CurrentUserProfile): UserLoginDTO {
  return {
    _id: profile.id,
    name: profile.name,
    username: profile.username,
    participantId: profile.participantId,
    phoneNumber: profile.phoneNumber,
    studentClass: profile.studentClass,
    teacherCode: profile.teacherCode,
    branchCode: profile.branchCode,
    role: profile.role,
    rank: profile.rank,
    totalExp: profile.totalExp,
    badges: profile.badges.map(({ badgeId, earnedAt }) => ({ badgeId, earnedAt: earnedAt.toISOString() })),
    status: profile.status,
    createdAt: profile.createdAt.toISOString(),
    updatedAt: profile.updatedAt.toISOString(),
  };
}