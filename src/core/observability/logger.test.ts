import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  createLogger,
  serializeError,
} from "@/core/observability/logger";

interface CallRecorder {
  readonly mock: { readonly calls: readonly (readonly unknown[])[] };
}

function spyOnConsole() {
  return {
    log: vi.spyOn(console, "log").mockImplementation(() => undefined),
    warn: vi.spyOn(console, "warn").mockImplementation(() => undefined),
    error: vi.spyOn(console, "error").mockImplementation(() => undefined),
  };
}

function readLastEntry(spy: CallRecorder): Record<string, unknown> {
  const lastLine = spy.mock.calls.at(-1)?.[0];

  return JSON.parse(String(lastLine)) as Record<string, unknown>;
}

describe("logger", () => {
  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "test");
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("routes each level to the matching console method", () => {
    const consoleSpies = spyOnConsole();
    const logger = createLogger("tests");

    logger.info("a");
    logger.warn("b");
    logger.error("c");

    expect(readLastEntry(consoleSpies.log)).toMatchObject({ level: "info", message: "a" });
    expect(readLastEntry(consoleSpies.warn)).toMatchObject({ level: "warn", message: "b" });
    expect(readLastEntry(consoleSpies.error)).toMatchObject({ level: "error", message: "c" });
  });

  it("never lets metadata override the core fields", () => {
    const consoleSpies = spyOnConsole();

    createLogger("tests").info("real message", {
      message: "forged",
      level: "error",
      module: "evil",
      timestamp: "1999-01-01",
      userId: "u1",
    });

    const entry = readLastEntry(consoleSpies.log);
    expect(entry).toMatchObject({ level: "info", module: "tests", message: "real message", userId: "u1" });
    expect(entry.timestamp).not.toBe("1999-01-01");
    expect(Object.keys(entry).slice(0, 4)).toEqual(["timestamp", "level", "module", "message"]);
  });

  it("serializes Error values found in metadata", () => {
    const consoleSpies = spyOnConsole();

    createLogger("tests").error("failed", { error: new Error("boom") });

    expect(readLastEntry(consoleSpies.error).error).toMatchObject({
      name: "Error",
      message: "boom",
      stack: expect.stringContaining("boom"),
    });
  });

  it("does not throw on circular references or BigInt values", () => {
    const consoleSpies = spyOnConsole();
    const circular: Record<string, unknown> = { name: "loop" };
    circular.self = circular;

    expect(() =>
      createLogger("tests").error("x", { circular, big: BigInt(10) }),
    ).not.toThrow();

    expect(readLastEntry(consoleSpies.error)).toMatchObject({
      circular: { name: "loop", self: "[Circular]" },
      big: "10",
    });
  });

  it("falls back to a safe line when serialization itself fails", () => {
    const consoleSpies = spyOnConsole();
    const hostile = {
      get boom(): string {
        throw new Error("getter exploded");
      },
    };

    expect(() => createLogger("tests").warn("x", hostile)).not.toThrow();

    expect(readLastEntry(consoleSpies.error)).toMatchObject({
      module: "logger",
      message: "Failed to serialize a log entry.",
      originalLevel: "warn",
      originalModule: "tests",
    });
  });

  it("redacts sensitive keys but keeps booleans, numbers, and dates", () => {
    const consoleSpies = spyOnConsole();

    createLogger("tests").info("done", {
      userId: "u1",
      temporaryPassword: "abc",
      generatedCredentials: [{ username: "u", temporaryPassword: "p" }],
      nested: { apiToken: "t" },
      hasPasswordChange: true,
      passwordChangedAt: new Date(0),
    });

    expect(readLastEntry(consoleSpies.log)).toMatchObject({
      userId: "u1",
      temporaryPassword: "[REDACTED]",
      generatedCredentials: "[REDACTED]",
      nested: { apiToken: "[REDACTED]" },
      hasPasswordChange: true,
      passwordChangedAt: "1970-01-01T00:00:00.000Z",
    });
  });

  it("masks credentials embedded in URIs inside messages and values", () => {
    const consoleSpies = spyOnConsole();

    createLogger("tests").error("connect mongodb+srv://admin:s3cret@cluster0.example.net/db", {
      detail: "retry mongodb://root:hunter2@localhost:27017",
    });

    const rawLine = String(consoleSpies.error.mock.calls.at(-1)?.[0]);
    expect(rawLine).not.toContain("s3cret");
    expect(rawLine).not.toContain("hunter2");
    expect(rawLine).toContain("//***@");
  });

  it("prints a compact human readable line in development", () => {
    vi.stubEnv("NODE_ENV", "development");
    const consoleSpies = spyOnConsole();

    createLogger("tests").warn("careful", { userId: "u1" });

    const line = String(consoleSpies.warn.mock.calls.at(-1)?.[0]);
    expect(line).toContain("[WARN] [tests] careful");
    expect(line).toContain('"userId": "u1"');
  });
});

describe("serializeError", () => {
  it("follows the cause chain and masks URI credentials at every level", () => {
    const rootCause = new Error("connect failed mongodb+srv://admin:s3cret@cluster0.example.net/db");
    const wrapper = new Error("wrapper", { cause: rootCause });

    const serialized = serializeError(wrapper);

    expect(JSON.stringify(serialized)).not.toContain("s3cret");
    expect(serialized).toMatchObject({
      name: "Error",
      message: "wrapper",
      cause: { message: expect.stringContaining("//***@") },
    });
  });

  it("stops following a cause that points back to itself", () => {
    const selfReferencing = new Error("loop");
    selfReferencing.cause = selfReferencing;

    expect(() => serializeError(selfReferencing)).not.toThrow();
  });

  it("keeps driver error codes", () => {
    const duplicateKeyError = Object.assign(new Error("E11000 duplicate key"), { code: 11000 });

    expect(serializeError(duplicateKeyError)).toMatchObject({ code: 11000 });
  });

  it("describes non-Error values that were thrown", () => {
    expect(serializeError({ reason: "plain object" })).toMatchObject({
      message: "A non-Error value was thrown.",
      value: { reason: "plain object" },
    });
  });
});