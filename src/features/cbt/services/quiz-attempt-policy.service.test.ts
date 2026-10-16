import { describe, expect, it } from "vitest";

import { buildCreatorDisplayName } from "@/features/cbt/services/creator-name.service";
import {
  calculateExpiresAt,
  calculateRemainingSeconds,
  decideSubmissionTiming,
  isAttemptExpired,
  orderQuestionIds,
  type RandomIntSource,
} from "@/features/cbt/services/quiz-attempt-policy.service";
import { USER_ROLE } from "@/features/users/constants/users.const";

const START = new Date("2026-10-05T07:00:00.000Z");
const EXPIRES = calculateExpiresAt(START, 10);

describe("attempt timing", () => {
  it("ends the attempt after the configured minutes", () => {
    expect(EXPIRES.toISOString()).toBe("2026-10-05T07:10:00.000Z");
  });

  it("is expired exactly at the deadline, not a millisecond before", () => {
    expect(isAttemptExpired(EXPIRES, new Date(EXPIRES.getTime() - 1))).toBe(false);
    expect(isAttemptExpired(EXPIRES, EXPIRES)).toBe(true);
  });

  it("counts the remaining whole seconds and never goes negative", () => {
    expect(calculateRemainingSeconds(EXPIRES, new Date(START.getTime() + 1_500))).toBe(598);
    expect(calculateRemainingSeconds(EXPIRES, new Date(EXPIRES.getTime() + 5_000))).toBe(0);
  });

  it("accepts a submission until the grace period ends, to the millisecond", () => {
    expect(decideSubmissionTiming(EXPIRES, new Date(EXPIRES.getTime() + 30_000))).toBe("on_time");
    expect(decideSubmissionTiming(EXPIRES, new Date(EXPIRES.getTime() + 30_001))).toBe("expired");
  });
});

describe("orderQuestionIds", () => {
  const IDS = Object.freeze(["a", "b", "c"]);

  it("keeps the original order unless randomizing", () => {
    expect(orderQuestionIds(IDS, false, () => 0)).toEqual(["a", "b", "c"]);
  });

  it("draws from the shrinking remainder using the injected source", () => {
    const calls: (readonly [number, number])[] = [];
    const draws = [2, 0];
    const source: RandomIntSource = (min, max) => {
      calls.push([min, max]);
      return draws[calls.length - 1] ?? 0;
    };

    expect(orderQuestionIds(IDS, true, source)).toEqual(["c", "a", "b"]);
    expect(calls).toEqual([[0, 3], [0, 2]]);
  });

  it("always returns a permutation, without touching the input", () => {
    const source: RandomIntSource = (min, max) => min + Math.floor(Math.random() * (max - min));

    Array.from({ length: 20 }).forEach(() => {
      expect([...orderQuestionIds(IDS, true, source)].sort()).toEqual(["a", "b", "c"]);
    });
    expect(IDS).toEqual(["a", "b", "c"]);
  });
});

describe("buildCreatorDisplayName", () => {
  it("uses one fixed name for admins and a trimmed 'Kak' prefix for everyone else", () => {
    expect(buildCreatorDisplayName(USER_ROLE.ADMIN.id, "Siapa pun")).toBe("Admin Quantum");
    expect(buildCreatorDisplayName(USER_ROLE.TEACHER.id, "  Sari ")).toBe("Kak Sari");
  });
});