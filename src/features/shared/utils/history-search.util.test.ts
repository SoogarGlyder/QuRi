// shared/utils/history-search.util.test.ts
import { describe, expect, it } from "vitest";

import { matchesKeywords, parseKeywords } from "@/shared/utils/history-search.util";

describe("history search", () => {
  it("splits on commas, trims, lowercases, and drops empty keywords", () => {
    expect(parseKeywords(" Matematika , , Bab 1 ")).toEqual(["matematika", "bab 1"]);
    expect(parseKeywords("   ")).toEqual([]);
  });

  it("needs every keyword to match some field, and everything matches without keywords", () => {
    const fields = ["Matematika", "Bab 1 Limit", null, "Senin, 5 Oktober 2026"];

    expect(matchesKeywords(fields, ["mate", "oktober"])).toBe(true);
    expect(matchesKeywords(fields, ["mate", "fisika"])).toBe(false);
    expect(matchesKeywords([null, undefined], ["x"])).toBe(false);
    expect(matchesKeywords([], [])).toBe(true);
  });
});