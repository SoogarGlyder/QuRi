import { beforeEach, describe, expect, it, vi } from "vitest";

import { BRANCH_ID } from "@/features/users/constants/branch.const";
import { TEACHER_RANK, USER_ROLE, USER_STATUS } from "@/features/users/constants/users.const";
import {
  deleteTeacherAccount,
  updateStudentAccount,
  updateTeacherAccount,
  type ManagementActor,
} from "@/features/users/services/user-management.service";

const repository = vi.hoisted(() => ({
  findAccountInScope: vi.fn(),
  updateAccountInScope: vi.fn(),
  deleteAccountInScope: vi.fn(),
  createUser: vi.fn(),
  createManyUsers: vi.fn(),
  findExistingIdentities: vi.fn(),
  findTeachers: vi.fn(),
  findAdmins: vi.fn(),
}));

vi.mock("@/features/users/repositories/user.repository", () => repository);
vi.mock("@/features/attendance", () => ({ deleteStudySessionsOfStudent: vi.fn() }));
vi.mock("@/features/auth/services/password.service", () => ({
  hashPassword: vi.fn(async () => "hashed"),
  generateTemporaryPassword: vi.fn(() => "temporary"),
}));

const TARGET_ID = "507f1f77bcf86cd799439011";

function buildActor(overrides: Partial<ManagementActor> = {}): ManagementActor {
  return {
    userId: "507f1f77bcf86cd799439099",
    role: USER_ROLE.TEACHER.id,
    branchCode: BRANCH_ID.CPT,
    isSuperAdmin: false,
    branchFilter: { branchCode: BRANCH_ID.CPT },
    ...overrides,
  };
}

function buildTarget(overrides: Record<string, unknown> = {}) {
  return {
    id: TARGET_ID,
    name: "Nama Lama",
    role: USER_ROLE.TEACHER.id,
    rank: TEACHER_RANK.FULL_TIME,
    status: USER_STATUS.ACTIVE,
    branchCode: BRANCH_ID.CPT,
    ...overrides,
  };
}

describe("user management service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("always queries with the entity role and the actor's branch filter", async () => {
    const actor = buildActor();
    repository.findAccountInScope.mockResolvedValue(null);

    const outcome = await updateStudentAccount(actor, TARGET_ID, { name: "Baru" });

    expect(outcome).toEqual({ status: "not_found" });
    expect(repository.findAccountInScope).toHaveBeenCalledWith(
      { role: USER_ROLE.STUDENT.id, branchFilter: actor.branchFilter },
      TARGET_ID,
    );
    expect(repository.updateAccountInScope).not.toHaveBeenCalled();
  });

  it("refuses to deactivate the actor's own account", async () => {
    const actor = buildActor();
    repository.findAccountInScope.mockResolvedValue(buildTarget({ id: actor.userId }));

    const outcome = await updateTeacherAccount(actor, actor.userId, {
      status: USER_STATUS.INACTIVE,
    });

    expect(outcome).toEqual({ status: "forbidden", reason: "SELF_DEACTIVATION" });
    expect(repository.updateAccountInScope).not.toHaveBeenCalled();
  });

  it("stops a non-admin from granting the academic staff rank", async () => {
    repository.findAccountInScope.mockResolvedValue(buildTarget());

    const outcome = await updateTeacherAccount(buildActor(), TARGET_ID, {
      rank: TEACHER_RANK.ACADEMIC_STAFF,
    });

    expect(outcome).toEqual({ status: "forbidden", reason: "ACADEMIC_STAFF_RANK_RESTRICTED" });
    expect(repository.updateAccountInScope).not.toHaveBeenCalled();
  });

  it("stops a non-admin from revoking the academic staff rank", async () => {
    repository.findAccountInScope.mockResolvedValue(
      buildTarget({ rank: TEACHER_RANK.ACADEMIC_STAFF }),
    );

    const outcome = await updateTeacherAccount(buildActor(), TARGET_ID, {
      rank: TEACHER_RANK.FREELANCE,
    });

    expect(outcome).toEqual({ status: "forbidden", reason: "ACADEMIC_STAFF_RANK_RESTRICTED" });
  });

  it("lets an admin grant the academic staff rank", async () => {
    repository.findAccountInScope.mockResolvedValue(buildTarget());
    repository.updateAccountInScope.mockResolvedValue(true);

    const outcome = await updateTeacherAccount(
      buildActor({ role: USER_ROLE.ADMIN.id }),
      TARGET_ID,
      { rank: TEACHER_RANK.ACADEMIC_STAFF },
    );

    expect(outcome.status).toBe("updated");
    expect(repository.updateAccountInScope).toHaveBeenCalledTimes(1);
  });

  it("reports the new name only when it actually changed", async () => {
    repository.findAccountInScope.mockResolvedValue(buildTarget({ name: "Sama" }));
    repository.updateAccountInScope.mockResolvedValue(true);

    const outcome = await updateTeacherAccount(buildActor(), TARGET_ID, { name: "Sama" });

    expect(outcome).toEqual({ status: "updated", newName: null, hasPasswordChange: false });
  });

  it("refuses to delete the actor's own account", async () => {
    const actor = buildActor();

    const outcome = await deleteTeacherAccount(actor, actor.userId);

    expect(outcome).toEqual({ status: "forbidden", reason: "SELF_DELETION" });
    expect(repository.deleteAccountInScope).not.toHaveBeenCalled();
  });
});