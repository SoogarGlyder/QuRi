import { describe, expect, it } from "vitest";

import {
  BRANCH_CONFIG,
  BRANCH_ID,
  QUANTUM_BRANCHES,
  isBranchId,
} from "@/features/users/constants/branch.const";

describe("branch constants", () => {
  it("keeps every branch id at the configured code length", () => {
    Object.values(BRANCH_ID).forEach((id) => {
      expect(id).toHaveLength(BRANCH_CONFIG.CODE_LENGTH);
    });
  });

  it("uses unique branch ids", () => {
    const ids = Object.values(BRANCH_ID);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("links each branch entry to the id of its own key", () => {
    Object.entries(QUANTUM_BRANCHES).forEach(([key, branch]) => {
      expect(branch.id).toBe(BRANCH_ID[key as keyof typeof BRANCH_ID]);
    });
  });

  it("recognizes only known ids", () => {
    expect(isBranchId("010101")).toBe(true);
    expect(isBranchId("999999")).toBe(false);
  });
});