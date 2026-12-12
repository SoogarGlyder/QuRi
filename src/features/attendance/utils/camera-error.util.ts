// attendance/utils/camera-error.util.ts
import { SCAN_UI_MESSAGE } from "@/features/attendance/constants/scan-ui-message.const";

export function readErrorName(error: unknown): string {
  if (typeof error === "object" && error !== null && "name" in error) {
    const { name } = error as { name: unknown };

    return typeof name === "string" ? name : "";
  }

  return "";
}

/** Nama galat standar MediaDevices.getUserMedia. */
export function describeCameraError(error: unknown): string {
  switch (readErrorName(error)) {
    case "NotAllowedError":
    case "PermissionDeniedError":
      return SCAN_UI_MESSAGE.CAMERA_DENIED;
    case "NotFoundError":
    case "DevicesNotFoundError":
    case "OverconstrainedError":
      return SCAN_UI_MESSAGE.CAMERA_MISSING;
    case "NotReadableError":
    case "TrackStartError":
    case "AbortError":
      return SCAN_UI_MESSAGE.CAMERA_BUSY;
    case "SecurityError":
      return SCAN_UI_MESSAGE.CAMERA_INSECURE;
    default:
      return SCAN_UI_MESSAGE.CAMERA_FAILED;
  }
}