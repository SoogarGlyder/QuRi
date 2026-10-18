import { describe, expect, it } from "vitest";

import {
  resolveLeaderboardScope,
  toBranchFilter,
} from "@/features/gamification/services/leaderboard-scope.service";
import { BRANCH_ID } from "@/features/users/constants/branch.const";
import { USER_ROLE } from "@/features/users/constants/users.const";

describe("leaderboard scope", () => {
  it("lets only a super admin see every branch", () => {
    const scope = resolveLeaderboardScope({ role: USER_ROLE.ADMIN.id, branchCode: BRANCH_ID.CENTER });

    expect(scope).toEqual({ kind: "all" });
    expect(toBranchFilter(scope)).toEqual({});
  });

  it.each([
    ["an admin of a branch", USER_ROLE.ADMIN.id, BRANCH_ID.KBY],
    ["a student", USER_ROLE.STUDENT.id, BRANCH_ID.CPT],
    ["a teacher", USER_ROLE.TEACHER.id, BRANCH_ID.PTK],
  ])("keeps %s inside their own branch", (_label, role, branchCode) => {
    const scope = resolveLeaderboardScope({ role, branchCode });

    expect(scope).toEqual({ kind: "branch", branchCode });
    expect(toBranchFilter(scope)).toEqual({ branchCode });
  });

  it("does not turn a teacher or student coded to the center branch into a super admin", () => {
    [USER_ROLE.TEACHER.id, USER_ROLE.STUDENT.id].forEach((role) => {
      expect(resolveLeaderboardScope({ role, branchCode: BRANCH_ID.CENTER })).toEqual({
        kind: "branch",
        branchCode: BRANCH_ID.CENTER,
      });
    });
  });
});