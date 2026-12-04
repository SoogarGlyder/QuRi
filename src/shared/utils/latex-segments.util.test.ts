// shared/utils/latex-segments.util.test.ts
import { describe, expect, it } from "vitest";

import { splitFormulaSegments } from "@/shared/utils/latex-segments.util";

describe("splitFormulaSegments", () => {
  it("splits text and formulas in order", () => {
    expect(splitFormulaSegments("Nilai $x^2$ dan $y$.")).toEqual([
      { kind: "text", value: "Nilai " },
      { kind: "formula", value: "x^2" },
      { kind: "text", value: " dan " },
      { kind: "formula", value: "y" },
      { kind: "text", value: "." },
    ]);
  });

  it("keeps text without a formula whole, and a lone dollar as text", () => {
    expect(splitFormulaSegments("tanpa rumus")).toEqual([{ kind: "text", value: "tanpa rumus" }]);
    expect(splitFormulaSegments("harga $5")).toEqual([{ kind: "text", value: "harga $5" }]);
  });

  it("handles adjacent formulas, a formula at both ends, and empty input", () => {
    expect(splitFormulaSegments("$a$$b$")).toEqual([{ kind: "formula", value: "a" }, { kind: "formula", value: "b" }]);
    expect(splitFormulaSegments("$a$")).toEqual([{ kind: "formula", value: "a" }]);
    expect(splitFormulaSegments("")).toEqual([]);
  });

  it("does not treat an empty pair of dollars as a formula", () => {
    expect(splitFormulaSegments("$$")).toEqual([{ kind: "text", value: "$$" }]);
  });
});