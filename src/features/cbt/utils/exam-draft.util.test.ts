// cbt/utils/exam-draft.util.test.ts
import { describe, expect, it } from "vitest";

import { buildDraftKey, parseDraft } from "@/features/cbt/utils/exam-draft.util";

describe("buildDraftKey", () => {
  it("includes the server start time, so a reset exam does not inherit old answers", () => {
    const first = buildDraftKey({ quizId: "q", startedAt: "2026-10-05T07:00:00.000Z", userId: "u" });
    const second = buildDraftKey({ quizId: "q", startedAt: "2026-10-05T09:00:00.000Z", userId: "u" });

    expect(first).not.toBe(second);
  });
});

describe("parseDraft", () => {
  it("reads a valid draft", () => {
    expect(parseDraft(JSON.stringify({ answers: { q1: "A", q2: ["A", "B"] }, violations: 2 }))).toEqual({
      answers: { q1: "A", q2: ["A", "B"] },
      violations: 2,
    });
  });

  it.each([
    [null],
    ["not json"],
    ["[]"],
    ['{"answers":[]}'],
    ['{"answers":{"q1":5}}'],
    ['{"answers":{"q1":[1]}}'],
  ])("returns null for %j", (raw) => {
    expect(parseDraft(raw)).toBeNull();
  });

  it("falls back to zero violations for a missing or bad count", () => {
    expect(parseDraft('{"answers":{}}')?.violations).toBe(0);
    expect(parseDraft('{"answers":{},"violations":-1}')?.violations).toBe(0);
    expect(parseDraft('{"answers":{},"violations":1.5}')?.violations).toBe(0);
  });
});