import { describe, expect, it } from "vitest";

import {
  resolveClaimRejection,
  type MissionClaimState,
} from "@/features/gamification/services/mission-claim-policy.service";

describe("resolveClaimRejection", () => {
  it.each<[string, MissionClaimState | null, string]>([
    ["no such mission today", null, "not_found"],
    ["a mission that is not completed yet", { isCompleted: false, isClaimed: false }, "not_completed"],
    ["a mission whose reward was claimed", { isCompleted: true, isClaimed: true }, "already_claimed"],
    ["a claimed mission even if never marked completed", { isCompleted: false, isClaimed: true }, "already_claimed"],
    ["state that changed between the failed claim and this read", { isCompleted: true, isClaimed: false }, "already_claimed"],
  ])("%s → %s", (_label, state, expected) => {
    expect(resolveClaimRejection(state)).toBe(expected);
  });
});