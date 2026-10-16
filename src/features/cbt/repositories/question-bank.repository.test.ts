import { describe, expect, it, vi } from "vitest";

import {
  BANK_LIST_FIELDS,
  bankListRowSchema,
} from "@/features/cbt/repositories/question-bank.repository";

vi.mock("@/core/infrastructure/database/mongodb", () => ({ connectToDatabase: vi.fn() }));

describe("question bank list projection", () => {
  // Pelajaran dari findTeachers: proyeksi yang kurang satu field membuat SELURUH baris dibuang diam-diam.
  it("fetches every field the row schema requires", () => {
    const selected = new Set<string>(BANK_LIST_FIELDS);
    const computed = new Set(["_id", "questionsCount"]);
    const missing = Object.keys(bankListRowSchema.shape).filter((key) => !computed.has(key) && !selected.has(key));

    expect(missing).toEqual([]);
  });
});