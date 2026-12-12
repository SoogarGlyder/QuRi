// attendance/utils/scan-kind.util.test.ts
import { describe, expect, it } from "vitest";

import { BARCODE_PREFIX } from "@/features/attendance/constants/attendance.const";
import { detectScanKind } from "@/features/attendance/utils/scan-kind.util";

describe("detectScanKind", () => {
  it.each([
    [BARCODE_PREFIX.CONSULTATION, "consultation"],
    [`  ${BARCODE_PREFIX.CONSULTATION}  `, "consultation"],
    [BARCODE_PREFIX.ADMIN, "staff"],
    [`${BARCODE_PREFIX.CLASS}507f1f77bcf86cd799439011.123.abc`, "class"],
    [`${BARCODE_PREFIX.CONSULTATION}-X`, "unknown"],
    [BARCODE_PREFIX.CONSULTATION.toLowerCase(), "unknown"],
    ["HALO", "unknown"],
    ["", "unknown"],
  ])("%j → %s", (text, expected) => {
    expect(detectScanKind(text)).toBe(expected);
  });
});