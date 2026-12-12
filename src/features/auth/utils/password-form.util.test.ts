// auth/utils/password-form.util.test.ts
import { describe, expect, it } from "vitest";

import { PROFILE_UI_MESSAGE } from "@/features/auth/constants/profile-ui-message.const";
import { validatePasswordChange } from "@/features/auth/utils/password-form.util";

const VALID = { currentPassword: "lama-12345", newPassword: "baru-12345", confirmation: "baru-12345" };

describe("validatePasswordChange", () => {
  it("accepts a valid change", () => {
    expect(validatePasswordChange(VALID)).toBeNull();
  });

  it.each([
    ["a missing current password", { currentPassword: "  " }, PROFILE_UI_MESSAGE.CURRENT_REQUIRED],
    ["a short new password", { newPassword: "pendek", confirmation: "pendek" }, PROFILE_UI_MESSAGE.PASSWORD_TOO_SHORT(8)],
    ["a password over 72 bytes", { newPassword: "é".repeat(40), confirmation: "é".repeat(40) }, PROFILE_UI_MESSAGE.PASSWORD_TOO_LONG],
    ["the same password", { newPassword: "lama-12345", confirmation: "lama-12345" }, PROFILE_UI_MESSAGE.PASSWORD_UNCHANGED],
    ["a different confirmation", { confirmation: "lain-12345" }, PROFILE_UI_MESSAGE.PASSWORD_MISMATCH],
  ])("rejects %s", (_label, overrides, message) => {
    expect(validatePasswordChange({ ...VALID, ...overrides })).toBe(message);
  });
});