// gamification/constants/badge-style.const.test.ts
import { describe, expect, it } from "vitest";

import { BADGE_BACKGROUND, badgeStyleOf } from "@/features/gamification/constants/badge-style.const";
import { GAMIFICATION } from "@/features/gamification/constants/gamification.const";

describe("badge styles", () => {
  it("has a class for every badge of the dictionary, and no extra ones", () => {
    expect(Object.keys(BADGE_BACKGROUND).sort()).toEqual(Object.keys(GAMIFICATION.BADGE_DICTIONARY).sort());
  });

  it("returns the name and class of a known badge, and null for an unknown one", () => {
    expect(badgeStyleOf("first_blood")).toEqual({ name: "First Blood", background: "bg-red-500" });
    expect(badgeStyleOf("tidak_ada")).toBeNull();
    expect(badgeStyleOf("toString")).toBeNull();
  });
});