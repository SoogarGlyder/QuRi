import { describe, expect, it } from "vitest";

import {
  isMissionCode,
  resolveAchievedMissionCodes,
  type MissionEvent,
} from "@/features/gamification/services/mission-rules.service";

function finished(
  overrides: Partial<{ durationMinutes: number; endedAt: Date; distinctSubjectCount: number }> = {},
): MissionEvent {
  return {
    kind: "consultation_finished",
    durationMinutes: 0,
    endedAt: new Date("2026-10-05T07:00:00.000Z"), // 14:00 WIB
    distinctSubjectCount: 1,
    ...overrides,
  };
}

describe("resolveAchievedMissionCodes", () => {
  it("awards class attendance", () => {
    expect(resolveAchievedMissionCodes({ kind: "class_attended" })).toEqual(["HADIR_KELAS"]);
  });

  it("judges early arrival by the Jakarta hour, not the server hour", () => {
    // 07:59 UTC = 14:59 WIB (awal), 08:00 UTC = 15:00 WIB (bukan awal)
    expect(resolveAchievedMissionCodes({ kind: "arrived", at: new Date("2026-10-05T07:59:00.000Z") })).toEqual(["DATANG_AWAL"]);
    expect(resolveAchievedMissionCodes({ kind: "arrived", at: new Date("2026-10-05T08:00:00.000Z") })).toEqual([]);
  });

  it("awards duration missions by threshold", () => {
    expect(resolveAchievedMissionCodes(finished({ durationMinutes: 29 }))).toEqual([]);
    expect(resolveAchievedMissionCodes(finished({ durationMinutes: 30 }))).toEqual(["KONSUL_30"]);
    expect(resolveAchievedMissionCodes(finished({ durationMinutes: 60 }))).toEqual(["KONSUL_30", "KONSUL_60"]);
  });

  it("awards the night mission from 18:00 Jakarta time (still morning in UTC)", () => {
    const endedAt = new Date("2026-10-05T11:00:00.000Z"); // 18:00 WIB, 11:00 UTC

    expect(resolveAchievedMissionCodes(finished({ durationMinutes: 15, endedAt }))).toEqual(["KONSUL_MALAM"]);
  });

  it("awards the multi-subject mission once two different subjects were finished", () => {
    expect(resolveAchievedMissionCodes(finished({ distinctSubjectCount: 1 }))).toEqual([]);
    expect(resolveAchievedMissionCodes(finished({ distinctSubjectCount: 2 }))).toEqual(["MARATON_MAPEL"]);
  });
});

describe("isMissionCode", () => {
  it("accepts codes of the pool and nothing else", () => {
    expect(isMissionCode("KONSUL_30")).toBe(true);
    expect(isMissionCode("konsul_30")).toBe(false);
    expect(isMissionCode("")).toBe(false);
  });
});