// gamification/utils/student-level.util.test.ts
import { describe, expect, it } from "vitest";

import { calculateLevel } from "@/features/gamification/utils/student-level.util";

describe("calculateLevel", () => {
  it.each([
    [0, 1, 0, 0],
    [499, 1, 499, 100],
    [500, 2, 0, 0],
    [1250, 3, 250, 50],
    [-10, 1, 0, 0],
  ])("%s EXP → level %s, %s into level (%s%%)", (exp, level, into, percentage) => {
    expect(calculateLevel(exp, 500)).toEqual({ level, expIntoLevel: into, expPerLevel: 500, percentage });
  });
});