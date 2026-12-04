// auth/services/action-support.service.test.ts
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createActionSupport } from "@/features/auth/services/action-support.service";

const mocks = vi.hoisted(() => ({ getSession: vi.fn(), error: vi.fn(), createLogger: vi.fn() }));

vi.mock("@/features/auth/services/session.service", () => ({ getSession: mocks.getSession }));
vi.mock("@/core/observability/logger", () => ({
  createLogger: (scope: string) => {
    mocks.createLogger(scope);
    return { info: vi.fn(), warn: vi.fn(), error: mocks.error };
  },
  serializeError: (error: unknown) => ({ message: String(error) }),
}));

describe("createActionSupport", () => {
  beforeEach(() => vi.clearAllMocks());

  it("scopes the logger to the feature", () => {
    createActionSupport("cbt");

    expect(mocks.createLogger).toHaveBeenCalledWith("cbt.action");
  });

  it("tells an expired session from a forbidden one", async () => {
    const { denyAccess } = createActionSupport("cbt");

    mocks.getSession.mockResolvedValueOnce(null);
    expect(await denyAccess()).toMatchObject({ ok: false, message: expect.stringContaining("Sesi berakhir") });

    mocks.getSession.mockResolvedValueOnce({ userId: "u1" });
    expect(await denyAccess()).toMatchObject({ ok: false, message: expect.stringContaining("Akses Ditolak") });
  });

  it("returns what the task returns, and turns a thrown error into a logged failure", async () => {
    const { runAction } = createActionSupport("cbt");
    const success = { ok: true, message: "ok", data: 1 } as const;

    expect(await runAction("do it", "u1", "gagal", async () => success)).toBe(success);

    const failure = await runAction("do it", "u1", "gagal", async () => {
      throw new Error("boom");
    });

    expect(failure).toMatchObject({ ok: false, message: "gagal" });
    expect(mocks.error).toHaveBeenCalledWith("Failed to do it.", expect.objectContaining({ actorId: "u1" }));
  });
});