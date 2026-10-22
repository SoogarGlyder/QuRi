import { describe, expect, it } from "vitest";

import {
  canManageStaffAttendance,
  checkManualStaffDate,
  resolveStaffBranchCodes,
  type StaffAdminActor,
} from "@/features/attendance/services/staff-attendance-admin-policy.service";
import { BRANCH_ID } from "@/features/users/constants/branch.const";
import { TEACHER_RANK, USER_ROLE } from "@/features/users/constants/users.const";

function actor(overrides: Partial<StaffAdminActor>): StaffAdminActor {
  return { userId: "u", role: USER_ROLE.TEACHER.id, rank: TEACHER_RANK.FULL_TIME, branchCode: BRANCH_ID.CPT, ...overrides };
}

describe("staff attendance admin policy", () => {
  it.each([
    ["admin", actor({ role: USER_ROLE.ADMIN.id, rank: undefined }), true],
    ["academic staff", actor({ rank: TEACHER_RANK.ACADEMIC_STAFF }), true],
    ["homeroom", actor({ rank: TEACHER_RANK.HOMEROOM }), false],
    ["a teacher", actor({}), false],
    ["a student", actor({ role: USER_ROLE.STUDENT.id, rank: undefined }), false],
  ])("%s → %s", (_label, who, expected) => {
    expect(canManageStaffAttendance(who)).toBe(expected);
  });

  it("scopes branches: a branch actor sees the branch and the legacy default, only a super admin sees all", () => {
    expect(resolveStaffBranchCodes(actor({ role: USER_ROLE.ADMIN.id, rank: undefined }))).toEqual([BRANCH_ID.CPT, BRANCH_ID.CENTER]);
    expect(resolveStaffBranchCodes(actor({ role: USER_ROLE.ADMIN.id, rank: undefined, branchCode: BRANCH_ID.CENTER }))).toEqual(Object.values(BRANCH_ID));
    expect(resolveStaffBranchCodes(actor({ rank: TEACHER_RANK.ACADEMIC_STAFF, branchCode: BRANCH_ID.CENTER }))).toEqual([BRANCH_ID.CENTER]);
  });

  it("accepts today and past dates inside the academic year, and rejects the rest", () => {
    expect(checkManualStaffDate("2026-10-05", "2026-10-05")).toBe("ok");
    expect(checkManualStaffDate("2026-06-29", "2026-10-05")).toBe("ok");
    expect(checkManualStaffDate("2026-10-06", "2026-10-05")).toBe("future");
    expect(checkManualStaffDate("2026-06-28", "2026-10-05")).toBe("out_of_period");
    expect(checkManualStaffDate("2001-01-01", "2026-10-05")).toBe("out_of_period");
  });
});