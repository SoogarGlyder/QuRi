// dashboard/mappers/user.mapper.test.ts
import { describe, expect, it } from "vitest";

import { toUserLoginDto } from "@/features/dashboard/mappers/user.mapper";
import type { CurrentUserProfile } from "@/features/users";

const PROFILE: CurrentUserProfile = {
  id: "u1", name: "Budi", username: "budi", participantId: "P1", phoneNumber: "0812",
  studentClass: "10-1", teacherCode: null, branchCode: "010101", role: "siswa", rank: null, totalExp: 120,
  badges: [{ badgeId: "first_blood", earnedAt: new Date("2026-10-01T00:00:00.000Z") }],
  status: "aktif",
  createdAt: new Date("2026-07-01T00:00:00.000Z"),
  updatedAt: new Date("2026-10-05T00:00:00.000Z"),
};

describe("toUserLoginDto", () => {
  it("converts dates to ISO strings and keeps the identity fields", () => {
    expect(toUserLoginDto(PROFILE)).toMatchObject({
      _id: "u1",
      badges: [{ badgeId: "first_blood", earnedAt: "2026-10-01T00:00:00.000Z" }],
      createdAt: "2026-07-01T00:00:00.000Z",
    });
  });

  it("exposes only the expected keys: no password hash and no internal fields", () => {
    expect(Object.keys(toUserLoginDto(PROFILE)).sort()).toEqual(
      [
        "_id", "badges", "branchCode", "createdAt", "name", "participantId", "phoneNumber", "rank", "role",
        "status", "studentClass", "teacherCode", "totalExp", "updatedAt", "username",
      ].sort(),
    );
  });
});