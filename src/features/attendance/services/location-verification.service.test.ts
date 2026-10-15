import { beforeEach, describe, expect, it, vi } from "vitest";

import { verifyAttendanceLocation } from "@/features/attendance/services/location-verification.service";
import { BRANCH_ID, LOCATION_CHECK } from "@/features/users/constants/branch.const";

const mocks = vi.hoisted(() => ({ findBranchById: vi.fn() }));

vi.mock("@/core/observability/logger", () => ({
  createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}));
vi.mock("@/features/users/constants/branch.const", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/users/constants/branch.const")>()),
  findBranchById: mocks.findBranchById,
}));

const NOW = new Date("2026-10-05T07:35:00.000Z");
const CAMPUS = { lat: -6.2, lng: 106.8 };

function buildLocation(overrides: Partial<{ lat: number; accuracyMeters: number; capturedAtMs: number }> = {}) {
  return {
    lat: CAMPUS.lat,
    lng: CAMPUS.lng,
    accuracyMeters: 20,
    capturedAtMs: NOW.getTime() - 5_000,
    ...overrides,
  };
}

function check(location = buildLocation()) {
  return verifyAttendanceLocation({ branchCode: BRANCH_ID.CPT, location, now: NOW });
}

describe("verifyAttendanceLocation", () => {
  beforeEach(() => {
    mocks.findBranchById.mockReset();
  });

  it("skips the check for branches with the check disabled", () => {
    mocks.findBranchById.mockReturnValue({ locationCheck: LOCATION_CHECK.DISABLED, coordinates: null });

    expect(verifyAttendanceLocation({ branchCode: BRANCH_ID.CPT, location: undefined, now: NOW })).toEqual({ ok: true });
  });

  it("fails closed when a required branch has no coordinates", () => {
    mocks.findBranchById.mockReturnValue({ locationCheck: LOCATION_CHECK.REQUIRED, coordinates: null });

    expect(check()).toMatchObject({ ok: false, reason: "LOCATION_NOT_CONFIGURED" });
  });

  it("fails closed for an unknown branch", () => {
    mocks.findBranchById.mockReturnValue(null);

    expect(check()).toMatchObject({ ok: false, reason: "LOCATION_NOT_CONFIGURED" });
  });

  describe("with a required branch", () => {
    beforeEach(() => {
      mocks.findBranchById.mockReturnValue({ locationCheck: LOCATION_CHECK.REQUIRED, coordinates: CAMPUS });
    });

    it("asks for a location when none was sent", () => {
      expect(verifyAttendanceLocation({ branchCode: BRANCH_ID.CPT, location: undefined, now: NOW })).toMatchObject({
        ok: false,
        reason: "LOCATION_REQUIRED",
      });
    });

    it("accepts a fresh, accurate reading at the campus", () => {
      expect(check()).toEqual({ ok: true });
    });

    it("rejects readings outside the radius with the distance", () => {
      expect(check(buildLocation({ lat: CAMPUS.lat + 0.01 }))).toMatchObject({
        ok: false,
        reason: "LOCATION_OUTSIDE",
      });
    });

    it("rejects inaccurate and stale readings", () => {
      expect(check(buildLocation({ accuracyMeters: 400 }))).toMatchObject({ reason: "LOCATION_INACCURATE" });
      expect(check(buildLocation({ capturedAtMs: NOW.getTime() - 120_000 }))).toMatchObject({ reason: "LOCATION_STALE" });
    });
  });
});