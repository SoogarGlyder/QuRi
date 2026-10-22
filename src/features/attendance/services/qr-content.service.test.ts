import { describe, expect, it } from "vitest";

import { BARCODE_PREFIX } from "@/features/attendance/constants/attendance.const";
import { MAX_QR_LENGTH, classifyQrContent, normalizeQrText } from "@/features/attendance/services/qr-content.service";

describe("normalizeQrText", () => {
  it("trims and uppercases, and tolerates empty input", () => {
    expect(normalizeQrText(" qr-admin-staff ")).toBe(BARCODE_PREFIX.ADMIN);
    expect(normalizeQrText(null)).toBe("");
    expect(normalizeQrText(undefined)).toBe("");
  });
});

describe("classifyQrContent", () => {
  it("accepts the static consultation and staff codes, whatever the case or padding", () => {
    expect(classifyQrContent(BARCODE_PREFIX.CONSULTATION)).toMatchObject({ type: "consultation", valid: true });
    expect(classifyQrContent(` ${BARCODE_PREFIX.ADMIN.toLowerCase()} `)).toMatchObject({ type: "staff", valid: true });
  });

  it("never lets a class code be printed, in the old static format or any other", () => {
    expect(classifyQrContent(`${BARCODE_PREFIX.CLASS}507f1f77bcf86cd799439011`)).toMatchObject({ type: "class", valid: false });
    expect(classifyQrContent(`${BARCODE_PREFIX.CLASS}MATEMATIKA`)).toMatchObject({ type: "class", valid: false });
    expect(classifyQrContent(BARCODE_PREFIX.CLASS).valid).toBe(false);
  });

  it("rejects a suffix on a static code (the scanner uses strict equality)", () => {
    expect(classifyQrContent(`${BARCODE_PREFIX.CONSULTATION}-X`).valid).toBe(false);
    expect(classifyQrContent(`${BARCODE_PREFIX.ADMIN}1`).valid).toBe(false);
  });

  it("rejects random, empty, and too long content", () => {
    expect(classifyQrContent("HALO")).toMatchObject({ type: "unknown", valid: false });
    expect(classifyQrContent("").valid).toBe(false);
    expect(classifyQrContent("A".repeat(MAX_QR_LENGTH + 1)).valid).toBe(false);
  });
});