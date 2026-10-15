import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

import { getAttendanceEnvConfig } from "@/core/config/env";
import {
  ATTENDANCE_CONFIG,
  BARCODE_PREFIX,
} from "@/features/attendance/constants/attendance.const";
import { isValidObjectId } from "@/shared/utils/validation.util";

const MS_PER_SECOND = 1_000;
const SIGNATURE_BYTES = 16;
const TOKEN_PART_COUNT = 3;
const WINDOW_INDEX_PATTERN = /^\d{1,12}$/;

export type QrTokenVerification =
  | { readonly status: "valid"; readonly scheduleId: string }
  | { readonly status: "malformed" | "forged" | "expired" };

function getWindowMs(): number {
  return ATTENDANCE_CONFIG.QR_TOKEN_WINDOW_SECONDS * MS_PER_SECOND;
}

function getWindowIndex(now: Date): number {
  return Math.floor(now.getTime() / getWindowMs());
}

function sign(secret: string, scheduleId: string, windowIndex: number): Buffer {
  return createHmac("sha256", secret)
    .update(`${scheduleId}.${windowIndex}`)
    .digest()
    .subarray(0, SIGNATURE_BYTES);
}

/** Format: QR-KLS-<scheduleId>.<nomorJendela>.<tandatangan>. QR lama (hanya scheduleId) ditolak. */
export function createClassQrText(
  secret: string,
  scheduleId: string,
  now: Date = new Date(),
): { readonly qrText: string; readonly expiresAt: Date } {
  const windowIndex = getWindowIndex(now);
  const signature = sign(secret, scheduleId, windowIndex).toString("base64url");

  return {
    qrText: `${BARCODE_PREFIX.CLASS}${scheduleId}.${windowIndex}.${signature}`,
    expiresAt: new Date((windowIndex + 1) * getWindowMs()),
  };
}

export function verifyClassQrText(
  secret: string,
  qrText: string,
  now: Date = new Date(),
): QrTokenVerification {
  if (!qrText.startsWith(BARCODE_PREFIX.CLASS)) return { status: "malformed" };

  const parts = qrText.slice(BARCODE_PREFIX.CLASS.length).split(".");
  const [scheduleId, windowText, signatureText] = parts;

  if (
    parts.length !== TOKEN_PART_COUNT ||
    scheduleId === undefined ||
    windowText === undefined ||
    signatureText === undefined ||
    !isValidObjectId(scheduleId) ||
    !WINDOW_INDEX_PATTERN.test(windowText)
  ) {
    return { status: "malformed" };
  }

  const windowIndex = Number(windowText);
  const expectedSignature = sign(secret, scheduleId, windowIndex);
  const givenSignature = Buffer.from(signatureText, "base64url");

  if (
    givenSignature.length !== expectedSignature.length ||
    !timingSafeEqual(givenSignature, expectedSignature)
  ) {
    return { status: "forged" };
  }

  const currentWindow = getWindowIndex(now);
  const isFresh =
    windowIndex >= currentWindow - ATTENDANCE_CONFIG.QR_TOKEN_ACCEPTED_PAST_WINDOWS &&
    windowIndex <= currentWindow + ATTENDANCE_CONFIG.QR_TOKEN_ACCEPTED_FUTURE_WINDOWS;

  return isFresh ? { status: "valid", scheduleId } : { status: "expired" };
}

export function generateClassQr(scheduleId: string, now?: Date) {
  return createClassQrText(getAttendanceEnvConfig().qrSecret, scheduleId, now);
}

export function verifyClassQr(qrText: string, now?: Date): QrTokenVerification {
  return verifyClassQrText(getAttendanceEnvConfig().qrSecret, qrText, now);
}