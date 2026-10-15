import { describe, expect, it } from "vitest";

import { staffScanInputSchema } from "@/features/attendance/schemas/attendance.schema";

const LOCATION = { lat: -6.2, lng: 106.8, accuracyMeters: 20, capturedAtMs: 1_790_000_000_000 };

describe("staffScanInputSchema", () => {
  it("trims the qr text and accepts a scan without a location", () => {
    expect(staffScanInputSchema.parse({ qrText: "  QR-ADMIN-STAFF  " })).toEqual({
      qrText: "QR-ADMIN-STAFF",
      location: undefined,
    });
  });

  it("treats a null or blank location as not sent (the old client sent null)", () => {
    expect(staffScanInputSchema.parse({ qrText: "x", location: null }).location).toBeUndefined();
  });

  it("accepts a complete browser location reading", () => {
    expect(staffScanInputSchema.parse({ qrText: "x", location: LOCATION }).location).toEqual(LOCATION);
  });

  it.each([
    ["a reading without accuracy", { lat: -6.2, lng: 106.8 }],
    ["a latitude outside the globe", { ...LOCATION, lat: 91 }],
    ["a negative accuracy", { ...LOCATION, accuracyMeters: -1 }],
    ["text instead of numbers", { ...LOCATION, lat: "-6.2" }],
  ])("rejects %s", (_label, location) => {
    expect(staffScanInputSchema.safeParse({ qrText: "x", location }).success).toBe(false);
  });

  it.each(["", "   ", "x".repeat(129)])("rejects the qr text %j", (qrText) => {
    expect(staffScanInputSchema.safeParse({ qrText }).success).toBe(false);
  });
});