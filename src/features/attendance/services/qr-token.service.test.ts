import { describe, expect, it } from "vitest";

import { BARCODE_PREFIX } from "@/features/attendance/constants/attendance.const";
import {
  createClassQrText,
  verifyClassQrText,
} from "@/features/attendance/services/qr-token.service";

const SECRET = "s".repeat(32);
const SCHEDULE_ID = "507f1f77bcf86cd799439011";
const OTHER_SCHEDULE_ID = "507f1f77bcf86cd799439022";
const NOW = new Date("2026-10-05T07:35:00.000Z");
const MINUTE_MS = 60_000;

function issue(scheduleId: string = SCHEDULE_ID, at: Date = NOW): string {
  return createClassQrText(SECRET, scheduleId, at).qrText;
}

describe("class qr token", () => {
  it("accepts a fresh token and returns its schedule", () => {
    expect(verifyClassQrText(SECRET, issue(), NOW)).toEqual({ status: "valid", scheduleId: SCHEDULE_ID });
  });

  it("reports when the token expires", () => {
    const { expiresAt } = createClassQrText(SECRET, SCHEDULE_ID, NOW);

    expect(expiresAt.getTime()).toBe(NOW.getTime() + MINUTE_MS);
  });

  it("still accepts the previous window but not older ones", () => {
    const token = issue();

    expect(verifyClassQrText(SECRET, token, new Date(NOW.getTime() + MINUTE_MS)).status).toBe("valid");
    expect(verifyClassQrText(SECRET, token, new Date(NOW.getTime() + 2 * MINUTE_MS)).status).toBe("expired");
  });

  it("accepts a token from the next window (clock skew) but not from far in the future", () => {
    expect(verifyClassQrText(SECRET, issue(SCHEDULE_ID, new Date(NOW.getTime() + MINUTE_MS)), NOW).status).toBe("valid");
    expect(verifyClassQrText(SECRET, issue(SCHEDULE_ID, new Date(NOW.getTime() + 10 * MINUTE_MS)), NOW).status).toBe("expired");
  });

  it("rejects a tampered signature", () => {
    const [tokenHead, windowText, signature] = issue().split(".");
    const flippedFirstCharacter = signature?.startsWith("A") ? "B" : "A";
    const tampered = `${tokenHead}.${windowText}.${flippedFirstCharacter}${signature?.slice(1)}`;

    expect(verifyClassQrText(SECRET, tampered, NOW).status).toBe("forged");
  });

  it("rejects a token re-pointed to another schedule", () => {
    const repointed = issue().replace(SCHEDULE_ID, OTHER_SCHEDULE_ID);

    expect(verifyClassQrText(SECRET, repointed, NOW).status).toBe("forged");
  });

  it("rejects a token signed with another secret", () => {
    expect(verifyClassQrText("x".repeat(32), issue(), NOW).status).toBe("forged");
  });

  it.each([
    `${BARCODE_PREFIX.CLASS}${SCHEDULE_ID}`, // QR lama: hanya scheduleId
    "QR-KONSUL",
    `${BARCODE_PREFIX.CLASS}not-an-id.1.sig`,
    `${BARCODE_PREFIX.CLASS}${SCHEDULE_ID}.abc.sig`,
    `${BARCODE_PREFIX.CLASS}${SCHEDULE_ID}.1.sig.extra`,
  ])("treats %s as malformed", (qrText) => {
    expect(verifyClassQrText(SECRET, qrText, NOW).status).toBe("malformed");
  });
});