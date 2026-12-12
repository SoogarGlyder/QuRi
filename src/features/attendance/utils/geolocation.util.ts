// attendance/utils/geolocation.util.ts
import { SCAN_UI_MESSAGE } from "@/features/attendance/constants/scan-ui-message.const";

const LOCATION_TIMEOUT_MS = 8_000;
/** Bacaan boleh berumur sampai 10 detik (server menerima sampai 30 detik). */
const LOCATION_MAX_AGE_MS = 10_000;

export interface LocationReading {
  readonly lat: number;
  readonly lng: number;
  readonly accuracyMeters: number;
  readonly capturedAtMs: number;
}

export type LocationFailureReason = "unsupported" | "denied" | "unavailable" | "timeout";

export type LocationResult =
  | { readonly status: "ok"; readonly reading: LocationReading }
  | { readonly status: "unavailable"; readonly reason: LocationFailureReason };

export interface PositionLike {
  readonly coords: { readonly latitude: number; readonly longitude: number; readonly accuracy: number };
  readonly timestamp: number;
}

export function buildLocationReading(position: PositionLike): LocationReading {
  return {
    lat: position.coords.latitude,
    lng: position.coords.longitude,
    accuracyMeters: Math.max(0, position.coords.accuracy),
    capturedAtMs: Math.round(position.timestamp),
  };
}

/** Kode galat GeolocationPositionError: 1 izin ditolak, 2 posisi tidak tersedia, 3 waktu habis. */
export function toLocationFailureReason(code: number): LocationFailureReason {
  switch (code) {
    case 1:
      return "denied";
    case 3:
      return "timeout";
    default:
      return "unavailable";
  }
}

const FAILURE_MESSAGE: Readonly<Record<LocationFailureReason, string>> = {
  unsupported: SCAN_UI_MESSAGE.LOCATION_UNSUPPORTED,
  denied: SCAN_UI_MESSAGE.LOCATION_DENIED,
  unavailable: SCAN_UI_MESSAGE.LOCATION_UNAVAILABLE,
  timeout: SCAN_UI_MESSAGE.LOCATION_TIMEOUT,
};

export function describeLocationFailure(reason: LocationFailureReason): string {
  return FAILURE_MESSAGE[reason];
}

/** Pesan server (mis. "lokasi wajib") dilengkapi alasan lokasi gagal, supaya siswa tahu apa yang harus diperbaiki. */
export function appendLocationHint(message: string, location: LocationResult): string {
  return location.status === "ok" ? message : `${message} ${describeLocationFailure(location.reason)}`;
}

/**
 * Tidak pernah menolak dan tidak memblokir lebih dari 8 detik: cabang yang tidak mewajibkan lokasi tetap bisa
 * absen. Cabang yang mewajibkannya menolak di server, dan alasan kegagalan lokasi ditampilkan lewat appendLocationHint.
 */
export function readLocation(): Promise<LocationResult> {
  if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
    return Promise.resolve({ status: "unavailable", reason: "unsupported" });
  }

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({ status: "ok", reading: buildLocationReading(position) }),
      (error) => resolve({ status: "unavailable", reason: toLocationFailureReason(error.code) }),
      { enableHighAccuracy: true, timeout: LOCATION_TIMEOUT_MS, maximumAge: LOCATION_MAX_AGE_MS },
    );
  });
}