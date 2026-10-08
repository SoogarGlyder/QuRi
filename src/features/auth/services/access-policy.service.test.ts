import { describe, expect, it } from "vitest";

import {
  canEditAdminData,
  canViewAdminArea,
  isSuperAdmin,
} from "@/features/auth/services/access-policy.service";
import { QUANTUM_BRANCHES } from "@/features/users/constants/branch.const";
import { TEACHER_RANK, USER_ROLE } from "@/features/users/constants/users.const";

describe("access policy matrix", () => {
  it.each([
    { label: "admin", role: USER_ROLE.ADMIN.id, rank: undefined, canView: true, canEdit: true },
    { label: "academic staff", role: USER_ROLE.TEACHER.id, rank: TEACHER_RANK.ACADEMIC_STAFF, canView: true, canEdit: true },
    { label: "homeroom", role: USER_ROLE.TEACHER.id, rank: TEACHER_RANK.HOMEROOM, canView: true, canEdit: false },
    { label: "full-time teacher", role: USER_ROLE.TEACHER.id, rank: TEACHER_RANK.FULL_TIME, canView: false, canEdit: false },
    { label: "student", role: USER_ROLE.STUDENT.id, rank: undefined, canView: false, canEdit: false },
  ])("$label: view=$canView edit=$canEdit", ({ role, rank, canView, canEdit }) => {
    expect(canViewAdminArea({ role, rank })).toBe(canView);
    expect(canEditAdminData({ role, rank })).toBe(canEdit);
  });

  it("limits super admin to admins of the center branch", () => {
    expect(isSuperAdmin({ role: USER_ROLE.ADMIN.id, branchCode: QUANTUM_BRANCHES.CENTER.id })).toBe(true);
    expect(isSuperAdmin({ role: USER_ROLE.ADMIN.id, branchCode: "OTHER-BRANCH" })).toBe(false);
    expect(isSuperAdmin({ role: USER_ROLE.TEACHER.id, branchCode: QUANTUM_BRANCHES.CENTER.id })).toBe(false);
  });
});