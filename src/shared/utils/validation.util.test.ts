import { describe, expect, it } from "vitest";

import { escapeRegex, isAllowedStorageUrl, isValidObjectId } from "@/shared/utils/validation.util";

const STORAGE_POLICY = {
  allowedHosts: ["res.cloudinary.com"],
  requiredPathPrefix: "/my-cloud/",
};

describe("isAllowedStorageUrl", () => {
  it.each<[string | null, boolean]>([
    ["https://res.cloudinary.com/my-cloud/image/upload/a.png", true],
    ["http://res.cloudinary.com/my-cloud/image/upload/a.png", false],
    ["https://res.cloudinary.com/other-cloud/image/upload/a.png", false],
    ["https://evil.com/res.cloudinary.com/my-cloud/a.png", false],
    ["https://res.cloudinary.com.evil.com/my-cloud/a.png", false],
    ["https://res.cloudinary.com@evil.com/my-cloud/a.png", false],
    [" https://res.cloudinary.com/my-cloud/a.png", false],
    [null, false],
  ])("%s → %s", (url, expected) => {
    expect(isAllowedStorageUrl(url, STORAGE_POLICY)).toBe(expected);
  });
});

describe("isValidObjectId", () => {
  it("accepts exactly 24 hex characters and nothing else", () => {
    expect(isValidObjectId("507f1f77bcf86cd799439011")).toBe(true);
    expect(isValidObjectId(" 507f1f77bcf86cd799439011")).toBe(false);
    expect(isValidObjectId("short")).toBe(false);
    expect(isValidObjectId(undefined)).toBe(false);
  });
});

describe("escapeRegex", () => {
  it("escapes regex metacharacters", () => {
    expect(escapeRegex("a.b*c")).toBe("a\\.b\\*c");
  });
});