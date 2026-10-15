/**
 * @fileoverview Utilitas geolokasi murni (shared kernel): jarak antar koordinat GPS dan verifikasi lokasi.
 *
 * Koordinat dari klien bisa dipalsukan (mock location). Hasil di sini adalah
 * kontrol lunak; jangan jadikan satu-satunya bukti kehadiran.
 */

export interface GeoCoordinate {
  readonly lat: number;
  readonly lng: number;
}

export interface GeoReading extends GeoCoordinate {
  /** Radius ketidakpastian pembacaan, dalam meter (`coords.accuracy` dari browser). */
  readonly accuracyMeters: number;
  readonly capturedAt: Date;
}

export interface LocationCheckInput {
  readonly reading: GeoReading;
  readonly reference: GeoCoordinate;
  readonly radiusMeters: number;
  readonly maxAccuracyMeters: number;
  readonly maxAgeMs: number;
  readonly now?: Date;
}

export type LocationVerdict =
  | { readonly status: "within"; readonly distanceMeters: number }
  | { readonly status: "outside"; readonly distanceMeters: number }
  | { readonly status: "inaccurate"; readonly accuracyMeters: number }
  | { readonly status: "stale"; readonly ageMs: number }
  | { readonly status: "invalid" };

const EARTH_RADIUS_METERS = 6_371_000;
const MAX_LATITUDE = 90;
const MAX_LONGITUDE = 180;
const CLOCK_SKEW_TOLERANCE_MS = 60_000;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

export function isValidCoordinate({ lat, lng }: GeoCoordinate): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= MAX_LATITUDE &&
    Math.abs(lng) <= MAX_LONGITUDE
  );
}

/** Jarak Haversine dalam meter; `NaN` bila salah satu koordinat tidak valid. */
export function calculateDistanceInMeters(from: GeoCoordinate, to: GeoCoordinate): number {
  if (!isValidCoordinate(from) || !isValidCoordinate(to)) return Number.NaN;

  const latDeltaRadians = toRadians(to.lat - from.lat);
  const lngDeltaRadians = toRadians(to.lng - from.lng);

  const haversineTerm =
    Math.sin(latDeltaRadians / 2) ** 2 +
    Math.cos(toRadians(from.lat)) *
      Math.cos(toRadians(to.lat)) *
      Math.sin(lngDeltaRadians / 2) ** 2;
  const clampedTerm = Math.min(1, haversineTerm);

  return (
    EARTH_RADIUS_METERS *
    2 *
    Math.atan2(Math.sqrt(clampedTerm), Math.sqrt(1 - clampedTerm))
  );
}

/** Gagal-aman: koordinat atau radius yang tidak valid selalu berarti `false`. */
export function isWithinRadius(
  userLocation: GeoCoordinate,
  referenceLocation: GeoCoordinate,
  radiusInMeters: number,
): boolean {
  if (!Number.isFinite(radiusInMeters) || radiusInMeters < 0) return false;

  const distanceMeters = calculateDistanceInMeters(userLocation, referenceLocation);

  return Number.isFinite(distanceMeters) && distanceMeters <= radiusInMeters;
}

/**
 * Urutan keputusan: input valid → pembacaan cukup baru → akurasi cukup baik → jarak.
 * Pembacaan yang terlalu tidak akurat ditolak (bukan dianggap "di luar") agar UI
 * bisa meminta pengguna mencoba lagi di tempat terbuka.
 */
export function evaluateLocation({
  reading,
  reference,
  radiusMeters,
  maxAccuracyMeters,
  maxAgeMs,
  now = new Date(),
}: LocationCheckInput): LocationVerdict {
  const isInputValid =
    isValidCoordinate(reading) &&
    isValidCoordinate(reference) &&
    Number.isFinite(reading.accuracyMeters) &&
    reading.accuracyMeters >= 0 &&
    Number.isFinite(radiusMeters) &&
    radiusMeters >= 0 &&
    !Number.isNaN(reading.capturedAt.getTime());
  if (!isInputValid) return { status: "invalid" };

  const ageMs = now.getTime() - reading.capturedAt.getTime();
  if (ageMs < -CLOCK_SKEW_TOLERANCE_MS) return { status: "invalid" };
  if (ageMs > maxAgeMs) return { status: "stale", ageMs };

  if (reading.accuracyMeters > maxAccuracyMeters) {
    return { status: "inaccurate", accuracyMeters: reading.accuracyMeters };
  }

  const distanceMeters = calculateDistanceInMeters(reading, reference);

  return distanceMeters <= radiusMeters
    ? { status: "within", distanceMeters }
    : { status: "outside", distanceMeters };
}