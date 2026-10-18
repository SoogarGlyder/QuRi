import { describe, expect, it, vi } from "vitest";

import { resolveDashboardScope, type DashboardViewer } from "@/features/dashboard/services/dashboard-scope.service";
import { BRANCH_ID } from "@/features/users/constants/branch.const";
import { TEACHER_RANK, USER_ROLE } from "@/features/users/constants/users.const";

vi.mock("@/features/schedule", async () => ({
  resolveClassScope: (await import("@/features/schedule/services/schedule-policy.service")).resolveClassScope,
}));

function viewer(overrides: Partial<DashboardViewer>): DashboardViewer {
  return { userId: "u1", role: USER_ROLE.ADMIN.id, rank: undefined, branchCode: BRANCH_ID.CPT, assignedClasses: [], ...overrides };
}

describe("resolveDashboardScope", () => {
  it("lets only a real super admin see every branch", () => {
    expect(resolveDashboardScope(viewer({ branchCode: BRANCH_ID.CENTER }))).toEqual({
      branchFilter: {}, branchScope: { kind: "all" }, classes: null,
    });
  });

  it("keeps a teacher coded to the center branch inside that branch (the role is no longer faked as admin)", () => {
    const scope = resolveDashboardScope(
      viewer({ role: USER_ROLE.TEACHER.id, rank: TEACHER_RANK.ACADEMIC_STAFF, branchCode: BRANCH_ID.CENTER }),
    );

    expect(scope.branchFilter).toEqual({ branchCode: BRANCH_ID.CENTER });
    expect(scope.branchScope).toEqual({ kind: "branch", branchCode: BRANCH_ID.CENTER });
  });

  it("limits a homeroom teacher to the supervised classes, but not one without any", () => {
    const base = { role: USER_ROLE.TEACHER.id, rank: TEACHER_RANK.HOMEROOM } as const;

    expect(resolveDashboardScope(viewer({ ...base, assignedClasses: ["10-1"] })).classes).toEqual(["10-1"]);
    expect(resolveDashboardScope(viewer({ ...base, assignedClasses: [] })).classes).toBeNull();
  });
});