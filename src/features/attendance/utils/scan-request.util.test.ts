// attendance/utils/scan-request.util.test.ts
import { describe, expect, it } from "vitest";

import { SCAN_MODE } from "@/features/attendance/constants/attendance.const";
import { SCAN_UI_MESSAGE } from "@/features/attendance/constants/scan-ui-message.const";
import { validateScanRequest, type ScanRequestDraft } from "@/features/attendance/utils/scan-request.util";

const DRAFT: ScanRequestDraft = {
  mode: SCAN_MODE.CLASS, kind: "class", hasActiveConsultation: false, subject: "", teacher: "",
};

describe("validateScanRequest", () => {
  it("lets a class scan through in class mode, and rejects any other kind", () => {
    expect(validateScanRequest(DRAFT)).toBeNull();
    expect(validateScanRequest({ ...DRAFT, kind: "consultation" })).toBe(SCAN_UI_MESSAGE.NOT_CLASS_QR);
    expect(validateScanRequest({ ...DRAFT, kind: "staff" })).toBe(SCAN_UI_MESSAGE.NOT_CLASS_QR);
  });

  const CONSULTATION: ScanRequestDraft = { ...DRAFT, mode: SCAN_MODE.CONSULTATION, kind: "consultation" };

  it("rejects a non-consultation code in consultation mode", () => {
    expect(validateScanRequest({ ...CONSULTATION, kind: "class" })).toBe(SCAN_UI_MESSAGE.NOT_CONSULTATION_QR);
  });

  it("asks for subject, then teacher, only when a new consultation starts", () => {
    expect(validateScanRequest(CONSULTATION)).toBe(SCAN_UI_MESSAGE.PICK_SUBJECT);
    expect(validateScanRequest({ ...CONSULTATION, subject: "Matematika" })).toBe(SCAN_UI_MESSAGE.PICK_TEACHER);
    expect(validateScanRequest({ ...CONSULTATION, subject: "  ", teacher: "t1" })).toBe(SCAN_UI_MESSAGE.PICK_SUBJECT);
    expect(validateScanRequest({ ...CONSULTATION, subject: "Matematika", teacher: "t1" })).toBeNull();
  });

  it("does not ask again when a consultation is already running (the scan ends it)", () => {
    expect(validateScanRequest({ ...CONSULTATION, hasActiveConsultation: true })).toBeNull();
  });
});