// cbt/utils/exam-answers.util.test.ts
import { describe, expect, it } from "vitest";

import {
  buildSubmission, countUnanswered, isAnswered, normalizeReviewAnswer, selectedLabels, toggleChoice,
} from "@/features/cbt/utils/exam-answers.util";

describe("isAnswered", () => {
  it.each([["A", true], ["  ", false], ["", false], [[], false], [["A"], true], [undefined, false]])("%j → %s", (value, expected) => {
    expect(isAnswered(value)).toBe(expected);
  });
});

describe("buildSubmission", () => {
  it("follows the served order and sends null for unanswered questions", () => {
    expect(buildSubmission(["q2", "q1", "q3"], { q1: "B", q2: ["A", "C"], q3: "  " })).toEqual([["A", "C"], "B", null]);
  });

  it("does not leak the original array, and handles an empty exam", () => {
    const original = ["A"];
    const [entry] = buildSubmission(["q1"], { q1: original });

    expect(entry).toEqual(["A"]);
    expect(entry).not.toBe(original);
    expect(buildSubmission([], {})).toEqual([]);
  });
});

describe("countUnanswered", () => {
  it("counts questions without a usable answer", () => {
    expect(countUnanswered(["a", "b", "c"], { a: "X", b: "", c: [] })).toBe(2);
  });
});

describe("choices", () => {
  it("toggles a complex choice without mutating the previous answer", () => {
    const previous = ["A"];

    expect(toggleChoice(previous, "B")).toEqual(["A", "B"]);
    expect(toggleChoice(previous, "A")).toEqual([]);
    expect(toggleChoice(undefined, "C")).toEqual(["C"]);
    expect(previous).toEqual(["A"]);
  });

  it("reads the selected labels of any answer shape", () => {
    expect(selectedLabels(undefined)).toEqual([]);
    expect(selectedLabels("B")).toEqual(["B"]);
    expect(selectedLabels(["A", "C"])).toEqual(["A", "C"]);
  });
});

describe("normalizeReviewAnswer", () => {
  it("turns the single-element simplification of the server back into a list for complex questions", () => {
    expect(normalizeReviewAnswer("PG_KOMPLEKS", "A")).toEqual(["A"]);
    expect(normalizeReviewAnswer("PG_KOMPLEKS", "")).toEqual([]);
    expect(normalizeReviewAnswer("PG_KOMPLEKS", ["A", "B"])).toEqual(["A", "B"]);
    expect(normalizeReviewAnswer("PG", ["B"])).toBe("B");
    expect(normalizeReviewAnswer("ISIAN", "Jakarta")).toBe("Jakarta");
  });
});