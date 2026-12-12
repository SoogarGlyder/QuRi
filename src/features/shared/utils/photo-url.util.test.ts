// shared/utils/photo-url.util.test.ts
import { describe, expect, it } from "vitest";

import { isTrustedPhotoUrl } from "@/shared/utils/photo-url.util";

describe("isTrustedPhotoUrl", () => {
  it.each([
    ["https://res.cloudinary.com/mycloud/image/upload/a.jpg", true],
    ["http://res.cloudinary.com/mycloud/a.jpg", false],
    ["https://res.cloudinary.com.evil.example.com/a.jpg", false],
    ["https://evil.example.com/a.jpg", false],
    ["https://user@res.cloudinary.com/a.jpg", false],
    ["javascript:alert(1)", false],
    ["", false],
  ])("%s → %s", (url, expected) => {
    expect(isTrustedPhotoUrl(url)).toBe(expected);
  });
});