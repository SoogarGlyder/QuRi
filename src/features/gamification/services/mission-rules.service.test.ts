import { describe, expect, it } from "vitest";

import { resolveAchievedMissionCodes } from "@/features/gamification/services/mission-rules.service";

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
    const endedAt = new Date("2026-10-05T07:00:00.000Z"); // 14:00 WIB
    const codes = (durationMinutes: number) =>
      resolveAchievedMissionCodes({ kind: "consultation_finished", durationMinutes, endedAt });

    expect(codes(29)).toEqual([]);
    expect(codes(30)).toEqual(["KONSUL_30"]);
    expect(codes(60)).toEqual(["KONSUL_30", "KONSUL_60"]);
  });

  it("awards the night mission from 18:00 Jakarta time (an evening that is still morning in UTC)", () => {
    const endedAt = new Date("2026-10-05T11:00:00.000Z"); // 18:00 WIB, tetapi hanya 11:00 UTC

    expect(resolveAchievedMissionCodes({ kind: "consultation_finished", durationMinutes: 15, endedAt })).toEqual(["KONSUL_MALAM"]);
  });
});