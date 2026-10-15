import { beforeEach, describe, expect, it, vi } from "vitest";

import { BRANCH_ID } from "@/features/users/constants/branch.const";
import { USER_ROLE } from "@/features/users/constants/users.const";
import { changeOwnPassword } from "@/features/users/services/profile.service";
import type { ManagementActor } from "@/features/users/services/user-management.service";

const mocks = vi.hoisted(() => ({
  reserveLoginAttempt: vi.fn(),
  clearLoginAttempts: vi.fn(),
  verifyPassword: vi.fn(),
  findPasswordHashById: vi.fn(),
  updateAccount: vi.fn(),
}));

vi.mock("@/features/auth/services/login-throttle.service", () => ({
  reserveLoginAttempt: mocks.reserveLoginAttempt,
  clearLoginAttempts: mocks.clearLoginAttempts,
}));
vi.mock("@/features/auth/services/password.service", () => ({
  verifyPassword: mocks.verifyPassword,
}));
vi.mock("@/features/users/repositories/user.repository", () => ({
  findPasswordHashById: mocks.findPasswordHashById,
}));
vi.mock("@/features/users/services/user-management.service", () => ({
  updateAccount: mocks.updateAccount,
}));

const ACTOR: ManagementActor = {
  userId: "507f1f77bcf86cd799439011",
  role: USER_ROLE.STUDENT.id,
  branchCode: BRANCH_ID.CPT,
  isSuperAdmin: false,
  branchFilter: { branchCode: BRANCH_ID.CPT },
};
const REQUEST = { currentPassword: "lama", newPassword: "password-baru-1" };
const TICKET = { isBlocked: false };

describe("changeOwnPassword", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.reserveLoginAttempt.mockResolvedValue(TICKET);
    mocks.findPasswordHashById.mockResolvedValue("hash");
  });

  it("stops before touching the database when the throttle blocks the user", async () => {
    mocks.reserveLoginAttempt.mockResolvedValue({ isBlocked: true });

    expect(await changeOwnPassword(ACTOR, REQUEST)).toEqual({ status: "rate_limited" });
    expect(mocks.findPasswordHashById).not.toHaveBeenCalled();
    expect(mocks.reserveLoginAttempt).toHaveBeenCalledWith(
      expect.objectContaining({ scope: "password-change", clientIp: null }),
    );
  });

  it("keeps the old password and the throttle counter when the current password is wrong", async () => {
    mocks.verifyPassword.mockResolvedValue(false);

    expect(await changeOwnPassword(ACTOR, REQUEST)).toEqual({ status: "wrong_current_password" });
    expect(mocks.updateAccount).not.toHaveBeenCalled();
    expect(mocks.clearLoginAttempts).not.toHaveBeenCalled();
  });

  it("saves the new password for the actor only, then clears the throttle", async () => {
    mocks.verifyPassword.mockResolvedValue(true);
    mocks.updateAccount.mockResolvedValue({ status: "updated" });

    expect(await changeOwnPassword(ACTOR, REQUEST)).toEqual({ status: "changed" });
    expect(mocks.updateAccount).toHaveBeenCalledWith(
      expect.objectContaining({
        targetId: ACTOR.userId,
        role: ACTOR.role,
        password: REQUEST.newPassword,
      }),
    );
    expect(mocks.clearLoginAttempts).toHaveBeenCalledWith(TICKET);
  });
});