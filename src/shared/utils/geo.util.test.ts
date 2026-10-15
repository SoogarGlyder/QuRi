import { describe, expect, it } from "vitest";

import {
  calculateDistanceInMeters,
  evaluateLocation,
  isWithinRadius,
  type GeoReading,
} from "@/shared/utils/geo.util";

const ORIGIN = { lat: 0, lng: 0 };
const NOW = new Date("2026-10-05T07:00:00.000Z");

function buildReading(overrides: Partial<GeoReading> = {}): GeoReading {
  return {
    lat: 0.001,
    lng: 0,
    accuracyMeters: 20,
    capturedAt: new Date(NOW.getTime() - 5_000),
    ...overrides,
  };
}

function check(reading: GeoReading, overrides: { radiusMeters?: number } = {}) {
  return evaluateLocation({
    reading,
    reference: ORIGIN,
    radiusMeters: overrides.radiusMeters ?? 150,
    maxAccuracyMeters: 100,
    maxAgeMs: 30_000,
    now: NOW,
  });
}

describe("calculateDistanceInMeters", () => {
  it("returns zero for identical points and is symmetric", () => {
    const jakarta = { lat: -6.2088, lng: 106.8456 };
    const bandung = { lat: -6.9175, lng: 107.6191 };

    expect(calculateDistanceInMeters(jakarta, jakarta)).toBe(0);
    expect(calculateDistanceInMeters(jakarta, bandung)).toBeCloseTo(
      calculateDistanceInMeters(bandung, jakarta),
      6,
    );
  });

  it("measures one degree of latitude as about 111.19 km", () => {
    expect(calculateDistanceInMeters(ORIGIN, { lat: 1, lng: 0 })).toBeCloseTo(111_194.93, 0);
  });

  it("puts Jakarta and Bandung about 116 km apart", () => {
    const distance = calculateDistanceInMeters(
      { lat: -6.2088, lng: 106.8456 },
      { lat: -6.9175, lng: 107.6191 },
    );

    expect(distance).toBeGreaterThan(115_000);
    expect(distance).toBeLessThan(118_000);
  });

  it.each([
    { lat: Number.NaN, lng: 0 },
    { lat: 91, lng: 0 },
    { lat: 0, lng: 181 },
    { lat: Number.POSITIVE_INFINITY, lng: 0 },
  ])("returns NaN for the invalid coordinate %j", (invalid) => {
    expect(calculateDistanceInMeters(invalid, ORIGIN)).toBeNaN();
  });
});

describe("isWithinRadius", () => {
  it("includes points inside and excludes points outside the radius", () => {
    expect(isWithinRadius({ lat: 0.001, lng: 0 }, ORIGIN, 150)).toBe(true); // ±111 m
    expect(isWithinRadius({ lat: 0.002, lng: 0 }, ORIGIN, 150)).toBe(false); // ±222 m
  });

  it("includes a point exactly on the boundary", () => {
    const point = { lat: 0.001, lng: 0 };

    expect(isWithinRadius(point, ORIGIN, calculateDistanceInMeters(point, ORIGIN))).toBe(true);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, -1])("never accepts the radius %s", (radius) => {
    expect(isWithinRadius(ORIGIN, ORIGIN, radius)).toBe(false);
  });

  it("rejects invalid coordinates instead of passing by accident", () => {
    expect(isWithinRadius({ lat: Number.NaN, lng: 0 }, ORIGIN, 150)).toBe(false);
  });
});

describe("evaluateLocation", () => {
  it("accepts a fresh, accurate reading inside the radius", () => {
    expect(check(buildReading())).toMatchObject({ status: "within" });
  });

  it("reports readings outside the radius with their distance", () => {
    const verdict = check(buildReading({ lat: 0.002 }));

    expect(verdict.status).toBe("outside");
  });

  it("asks for a retry instead of judging an inaccurate reading", () => {
    expect(check(buildReading({ accuracyMeters: 400 }))).toEqual({
      status: "inaccurate",
      accuracyMeters: 400,
    });
  });

  it("rejects stale readings", () => {
    expect(check(buildReading({ capturedAt: new Date(NOW.getTime() - 60_000) }))).toMatchObject({
      status: "stale",
    });
  });

  it("treats a reading from the far future as invalid (clock skew)", () => {
    expect(check(buildReading({ capturedAt: new Date(NOW.getTime() + 10 * 60_000) }))).toEqual({
      status: "invalid",
    });
  });

  it("treats malformed input as invalid", () => {
    expect(check(buildReading({ lat: 91 }))).toEqual({ status: "invalid" });
    expect(check(buildReading({ accuracyMeters: Number.NaN }))).toEqual({ status: "invalid" });
    expect(check(buildReading(), { radiusMeters: Number.NaN })).toEqual({ status: "invalid" });
  });
});