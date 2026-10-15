import { describe, expect, it } from "vitest";

import { splitLegacyStatus } from "@/features/attendance/services/legacy-status.service";

describe("splitLegacyStatus", () => {
  it.each([
    ["sakit (demam)", { status: "sakit", notes: "demam" }],
    ["selesai", { status: "selesai", notes: null }],
    ["Izin (Acara Keluarga)", { status: "izin", notes: "Acara Keluarga" }],
    ["selesai (dihentikan manual oleh admin (45m))", { status: "selesai", notes: "dihentikan manual oleh admin (45m)" }],
    ["pinalti (dihentikan manual (pinalti - lupa scan))", { status: "pinalti", notes: "dihentikan manual (pinalti - lupa scan)" }],
    ["alpa ()", { status: "alpa", notes: null }],
  ])("splits %s", (raw, expected) => {
    expect(splitLegacyStatus(raw)).toEqual(expected);
  });

  it("leaves unknown statuses for manual review", () => {
    expect(splitLegacyStatus("hadir (x)")).toBeNull();
  });
});