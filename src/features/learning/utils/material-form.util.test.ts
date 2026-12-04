// features/learning/utils/material-form.util.test.ts
import { describe, expect, it } from "vitest";

import {
  INITIAL_MATERIAL_FORM,
  formatTargetPayload,
  isSafeUrl,
  normalizeMaterialUrl,
  targetToFormValue,
} from "@/features/learning/utils/material-form.util";

describe("normalizeMaterialUrl", () => {
  it("turns a Drive view link into a preview link and drops the query", () => {
    expect(normalizeMaterialUrl(" https://drive.google.com/file/d/ABC/view?usp=sharing ")).toBe(
      "https://drive.google.com/file/d/ABC/preview",
    );
  });

  it.each([
    "https://drive.google.com/file/d/ABC/edit",
    "https://docs.google.com/document/d/ABC/view",
    "http://drive.google.com/file/d/ABC/view",
    "https://example.com/view",
  ])("leaves %s alone", (url) => {
    expect(normalizeMaterialUrl(url)).toBe(url);
  });

  it("returns something that is not a URL as it is, trimmed", () => {
    expect(normalizeMaterialUrl("  bukan url ")).toBe("bukan url");
  });
});

describe("target helpers", () => {
  it("sends a class as a string and a student as a list", () => {
    expect(formatTargetPayload("KELAS", "10-1")).toBe("10-1");
    expect(formatTargetPayload("SISWA", "s1")).toEqual(["s1"]);
  });

  it.each([
    ["KELAS", "10-1", "10-1"],
    ["SISWA", ["s1"], "s1"],
    ["SISWA", [], ""],
    ["SISWA", ["s1", "s2"], null],
    ["SISWA", "username-lama", ""],
    ["KELAS", ["10-1"], ""],
  ] as const)("%s with %j → %j", (targetType, target, expected) => {
    expect(targetToFormValue(targetType, target)).toBe(expected);
  });
});

describe("isSafeUrl", () => {
  it.each([
    ["https://example.com/a", true],
    ["http://example.com/a", true],
    ["javascript:alert(1)", false],
    ["data:text/html,<b>x</b>", false],
    ["tidak valid", false],
  ])("%s → %s", (url, expected) => {
    expect(isSafeUrl(url)).toBe(expected);
  });
});

describe("INITIAL_MATERIAL_FORM", () => {
  it("is frozen and starts as an active link for the first class", () => {
    expect(Object.isFrozen(INITIAL_MATERIAL_FORM)).toBe(true);
    expect(INITIAL_MATERIAL_FORM).toMatchObject({ materialType: "LINK", targetType: "KELAS", isActive: true });
  });
});