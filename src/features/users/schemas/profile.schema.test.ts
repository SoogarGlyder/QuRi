import { describe, expect, it } from "vitest";

import { changePasswordSchema } from "@/features/users/schemas/change-password.schema";
import { ownProfileUpdateSchema } from "@/features/users/schemas/profile.schema";

describe("ownProfileUpdateSchema", () => {
  it("drops every field a profile owner must not change", () => {
    const result = ownProfileUpdateSchema.parse({
      name: "Budi",
      role: "admin",
      username: "x",
      password: "abcdefgh",
      status: "aktif",
      branchCode: "000000",
    });

    expect(result).toMatchObject({ name: "Budi" });
    ["role", "username", "password", "status", "branchCode"].forEach((field) => {
      expect(result).not.toHaveProperty(field);
    });
  });

  it("rejects hidden direction-control characters in names", () => {
    expect(ownProfileUpdateSchema.safeParse({ name: "Budi\u202Eisod" }).success).toBe(false);
  });

  it("rejects an update that changes nothing", () => {
    expect(ownProfileUpdateSchema.safeParse({}).success).toBe(false);
  });
});

describe("changePasswordSchema", () => {
  it("trims both passwords before comparing", () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: "password-lama",
      newPassword: " password-lama ",
    });

    expect(result.success).toBe(false);
  });

  it("rejects a new password that breaks the policy", () => {
    expect(
      changePasswordSchema.safeParse({ currentPassword: "lama", newPassword: "pendek" }).success,
    ).toBe(false);
  });

  it("accepts a valid change", () => {
    expect(
      changePasswordSchema.parse({ currentPassword: "lama", newPassword: "password-baru-1" }),
    ).toEqual({ currentPassword: "lama", newPassword: "password-baru-1" });
  });
});