import { createLogger } from "@/core/observability/logger";
import { ATTENDANCE_CONFIG } from "@/features/attendance/constants/attendance.const";
import type { ScanRejectionReason } from "@/features/attendance/constants/attendance-message.const";
import type { LocationReadingInput } from "@/features/attendance/schemas/attendance.schema";
import { findBranchById, LOCATION_CHECK } from "@/features/users/constants/branch.const";
import { evaluateLocation, type LocationVerdict } from "@/shared/utils/geo.util";

const logger = createLogger("location-verification.service");

export type LocationRejectionReason = Extract<ScanRejectionReason, `LOCATION_${string}`>;

export type LocationCheckResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: LocationRejectionReason; readonly detail: string };

const ALLOWED: LocationCheckResult = { ok: true };

function reject(reason: LocationRejectionReason, detail: string = ""): LocationCheckResult {
  return { ok: false, reason, detail };
}

function mapVerdict(verdict: LocationVerdict): LocationCheckResult {
  switch (verdict.status) {
    case "within":
      return ALLOWED;
    case "outside":
      return reject("LOCATION_OUTSIDE", String(Math.round(verdict.distanceMeters)));
    case "inaccurate":
      return reject("LOCATION_INACCURATE");
    case "stale":
      return reject("LOCATION_STALE");
    case "invalid":
      return reject("LOCATION_INVALID");
  }
}

/**
 * Cabang DISABLED tidak dicek. Cabang REQUIRED tanpa koordinat ditolak (fail-closed):
 * konfigurasi yang kurang tidak boleh berarti "semua orang lolos". Koordinat dari klien bisa
 * dipalsukan, jadi ini kontrol lunak yang melengkapi QR berputar, bukan penggantinya.
 */
export function verifyAttendanceLocation(input: {
  readonly branchCode: string;
  readonly location: LocationReadingInput | undefined;
  readonly now?: Date;
}): LocationCheckResult {
  const branch = findBranchById(input.branchCode);

  if (branch === null) {
    logger.error("Location check failed: unknown branch.", { branchCode: input.branchCode });
    return reject("LOCATION_NOT_CONFIGURED");
  }
  if (branch.locationCheck === LOCATION_CHECK.DISABLED) return ALLOWED;

  if (branch.coordinates === null) {
    logger.error("Location check is REQUIRED but the branch has no coordinates.", {
      branchCode: input.branchCode,
    });
    return reject("LOCATION_NOT_CONFIGURED");
  }
  if (input.location === undefined) return reject("LOCATION_REQUIRED");

  return mapVerdict(
    evaluateLocation({
      reading: {
        lat: input.location.lat,
        lng: input.location.lng,
        accuracyMeters: input.location.accuracyMeters,
        capturedAt: new Date(input.location.capturedAtMs),
      },
      reference: branch.coordinates,
      radiusMeters: ATTENDANCE_CONFIG.RADIUS_TOLERANCE_METERS,
      maxAccuracyMeters: ATTENDANCE_CONFIG.MAX_LOCATION_ACCURACY_METERS,
      maxAgeMs: ATTENDANCE_CONFIG.MAX_LOCATION_AGE_MS,
      now: input.now ?? new Date(),
    }),
  );
}