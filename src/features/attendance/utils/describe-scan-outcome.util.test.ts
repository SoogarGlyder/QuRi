// attendance/utils/describe-scan-outcome.util.test.ts
import { describe, expect, it } from "vitest";

import { describeScanVisual } from "@/features/attendance/utils/describe-scan-outcome.util";

describe("describeScanVisual", () => {
  it.each([
    ["class_checked_in", "success"],
    ["consultation_started", "success"],
    ["class_checked_out", "finished"],
    ["consultation_finished", "finished"],
    ["consultation_cancelled", "cancelled"],
    [null, "success"],
    ["status_baru", "success"],
  ])("status %s → %s", (status, tone) => {
    expect(describeScanVisual({ isError: false, status }).tone).toBe(tone);
  });

  it("shows an error whatever the status was", () => {
    expect(describeScanVisual({ isError: true, status: "class_checked_in" })).toEqual({ tone: "error", title: "Oops!" });
  });
});