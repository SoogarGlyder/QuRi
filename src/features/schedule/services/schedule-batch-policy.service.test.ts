// schedule/services/schedule-batch-policy.service.test.ts
import { describe, expect, it } from "vitest";

import { findOverlapInBatch, formatBatchRowMessage } from "@/features/schedule/services/schedule-batch-policy.service";

const row = (overrides: Record<string, string> = {}) => ({
  branchCode: "010101", targetClass: "10-1", date: "2026-10-05", startTime: "14:30", endTime: "16:00", ...overrides,
});

describe("findOverlapInBatch", () => {
  it("accepts rows that differ in class, branch, or day, and rows that only touch", () => {
    expect(findOverlapInBatch([
      row(), row({ targetClass: "10-2" }), row({ branchCode: "010401" }), row({ date: "2026-10-06" }),
      row({ startTime: "16:00", endTime: "17:30" }),
    ])).toBeNull();
  });

  it("returns the 1-based number of the first row that overlaps an earlier one", () => {
    expect(findOverlapInBatch([row(), row({ targetClass: "10-2" }), row({ startTime: "15:00", endTime: "17:00" })])).toBe(3);
  });

  it("handles empty input", () => {
    expect(findOverlapInBatch([])).toBeNull();
  });
});

describe("formatBatchRowMessage", () => {
  it("prefixes the row number only when there is one", () => {
    expect(formatBatchRowMessage(2, "jam salah")).toBe("Jadwal #2: jam salah");
    expect(formatBatchRowMessage(null, "kosong")).toBe("kosong");
  });
});