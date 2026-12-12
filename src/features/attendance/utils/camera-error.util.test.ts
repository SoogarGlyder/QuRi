// attendance/utils/camera-error.util.test.ts
import { describe, expect, it } from "vitest";

import { SCAN_UI_MESSAGE } from "@/features/attendance/constants/scan-ui-message.const";
import { describeCameraError, readErrorName } from "@/features/attendance/utils/camera-error.util";

describe("readErrorName", () => {
  it("reads the name of an error-like value and tolerates anything else", () => {
    expect(readErrorName(new DOMException("x", "NotAllowedError"))).toBe("NotAllowedError");
    expect(readErrorName({ name: "SecurityError" })).toBe("SecurityError");
    [null, undefined, "x", 5, { name: 5 }].forEach((value) => expect(readErrorName(value)).toBe(""));
  });
});

describe("describeCameraError", () => {
  it.each([
    ["NotAllowedError", SCAN_UI_MESSAGE.CAMERA_DENIED],
    ["NotFoundError", SCAN_UI_MESSAGE.CAMERA_MISSING],
    ["NotReadableError", SCAN_UI_MESSAGE.CAMERA_BUSY],
    ["SecurityError", SCAN_UI_MESSAGE.CAMERA_INSECURE],
    ["Aneh", SCAN_UI_MESSAGE.CAMERA_FAILED],
  ])("%s → message", (name, message) => {
    expect(describeCameraError({ name })).toBe(message);
  });
});