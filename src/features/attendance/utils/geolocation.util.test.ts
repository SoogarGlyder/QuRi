// attendance/utils/geolocation.util.test.ts
import { describe, expect, it } from "vitest";

import { SCAN_UI_MESSAGE } from "@/features/attendance/constants/scan-ui-message.const";
import {
  appendLocationHint,
  buildLocationReading,
  describeLocationFailure,
  toLocationFailureReason,
} from "@/features/attendance/utils/geolocation.util";

describe("buildLocationReading", () => {
  it("maps a browser position to the shape the server expects", () => {
    expect(
      buildLocationReading({ coords: { latitude: -6.17, longitude: 106.85, accuracy: 12.5 }, timestamp: 1_760_000_000_000 }),
    ).toEqual({ lat: -6.17, lng: 106.85, accuracyMeters: 12.5, capturedAtMs: 1_760_000_000_000 });
  });

  it("rounds the timestamp and never sends a negative accuracy", () => {
    const reading = buildLocationReading({ coords: { latitude: 0, longitude: 0, accuracy: -3 }, timestamp: 1_760_000_000_000.4 });

    expect(reading).toMatchObject({ accuracyMeters: 0, capturedAtMs: 1_760_000_000_000 });
  });
});

describe("toLocationFailureReason", () => {
  it.each([[1, "denied"], [2, "unavailable"], [3, "timeout"], [99, "unavailable"]])("code %s → %s", (code, reason) => {
    expect(toLocationFailureReason(code)).toBe(reason);
  });
});

describe("appendLocationHint", () => {
  it("leaves the server message alone when the location was read", () => {
    expect(
      appendLocationHint("Ditolak", { status: "ok", reading: { lat: 0, lng: 0, accuracyMeters: 5, capturedAtMs: 1 } }),
    ).toBe("Ditolak");
  });

  it("adds the reason when the location could not be read", () => {
    expect(appendLocationHint("Lokasi wajib.", { status: "unavailable", reason: "denied" })).toBe(
      `Lokasi wajib. ${SCAN_UI_MESSAGE.LOCATION_DENIED}`,
    );
    expect(describeLocationFailure("timeout")).toBe(SCAN_UI_MESSAGE.LOCATION_TIMEOUT);
  });
});