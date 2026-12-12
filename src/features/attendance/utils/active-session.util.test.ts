// attendance/utils/active-session.util.test.ts
import { describe, expect, it } from "vitest";

import { SESSION_TYPE } from "@/features/attendance/constants/attendance.const";
import { findOngoingSession, readCompanionTeacherId } from "@/features/attendance/utils/active-session.util";

const HISTORY = [
  { id: "a", sessionType: "kelas", status: "selesai" },
  { id: "b", sessionType: "konsul", status: "berjalan" },
  { id: "c", sessionType: "kelas", status: "berjalan" },
];

describe("findOngoingSession", () => {
  it("finds the running session of the asked type only", () => {
    expect(findOngoingSession(HISTORY, SESSION_TYPE.CONSULTATION)?.id).toBe("b");
    expect(findOngoingSession(HISTORY, SESSION_TYPE.CLASS)?.id).toBe("c");
    expect(findOngoingSession(HISTORY.slice(0, 1), SESSION_TYPE.CLASS)).toBeUndefined();
    expect(findOngoingSession([], SESSION_TYPE.CLASS)).toBeUndefined();
  });
});

describe("readCompanionTeacherId", () => {
  it.each([
    ["t1", "t1"],
    [{ _id: "t2" }, "t2"],
    [{}, ""],
    [null, ""],
    [undefined, ""],
  ])("%j → %j", (companion, expected) => {
    expect(readCompanionTeacherId(companion)).toBe(expected);
  });
});