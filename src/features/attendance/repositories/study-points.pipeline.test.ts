import type { PipelineStage } from "mongoose";
import { describe, expect, it } from "vitest";

import { SESSION_STATUS, SESSION_TYPE } from "@/features/attendance/constants/attendance.const";
import {
  SESSION_POINTS_EXPRESSION,
  buildStudyPointsPipeline,
  resolveStudyPointsBranchCodes,
  type StudyPointsQuery,
} from "@/features/attendance/repositories/study-points.pipeline";
import StudySession from "@/features/attendance/study-session.model";
import { BRANCH_ID } from "@/features/users/constants/branch.const";

type Document = Readonly<Record<string, unknown>>;

const START = new Date("2026-10-05T07:00:00.000Z");
const STUDENT_ID = "507f1f77bcf86cd799439011";

const QUERY: StudyPointsQuery = {
  studentIds: [STUDENT_ID],
  branchScope: { kind: "branch", branchCode: BRANCH_ID.CPT },
  range: { start: new Date("2026-09-28T17:00:00.000Z"), end: new Date("2026-10-28T16:59:59.999Z") },
  limit: 10,
};

function readStages(pipeline: readonly PipelineStage[]): readonly Record<string, unknown>[] {
  return pipeline.map((stage) => ({ ...stage }));
}

function minutesAfterStart(minutes: number): Date {
  return new Date(START.getTime() + minutes * 60_000);
}

/** Semua "$field" (bukan "$$variabel") yang muncul sebagai NILAI di dalam ekspresi. */
function collectFieldPaths(value: unknown): readonly string[] {
  if (typeof value === "string") {
    return value.startsWith("$") && !value.startsWith("$$") ? [value.slice(1)] : [];
  }
  if (Array.isArray(value)) return value.flatMap(collectFieldPaths);
  if (typeof value === "object" && value !== null) {
    return Object.values(value).flatMap(collectFieldPaths);
  }

  return [];
}

function toNumber(value: unknown): number | null {
  if (value instanceof Date) return value.getTime();

  return typeof value === "number" ? value : null;
}

function arithmetic(
  args: readonly unknown[],
  reducer: (numbers: readonly number[]) => number,
): number | null {
  const numbers = args.map(toNumber);
  const present = numbers.filter((value): value is number => value !== null);

  return present.length === numbers.length ? reducer(present) : null;
}

/** Evaluator mini untuk operator yang dipakai rumus poin. Operator lain membuat tes gagal dengan jelas. */
function evaluate(node: unknown, document: Document): unknown {
  if (typeof node === "string") return node.startsWith("$") ? (document[node.slice(1)] ?? null) : node;
  if (typeof node !== "object" || node === null || node instanceof Date) return node;

  const [operator, operand] = Object.entries(node)[0] ?? ["", undefined];
  const operands: readonly unknown[] = Array.isArray(operand) ? operand : [operand];

  if (operator === "$cond") {
    const [condition, thenBranch, elseBranch] = operands;

    return evaluate(condition, document)
      ? evaluate(thenBranch, document)
      : evaluate(elseBranch, document);
  }

  const args = operands.map((item) => evaluate(item, document));

  switch (operator) {
    case "$add":
      return arithmetic(args, (numbers) => numbers.reduce((total, value) => total + value, 0));
    case "$subtract":
      return arithmetic(args, (numbers) => (numbers[0] ?? 0) - (numbers[1] ?? 0));
    case "$divide":
      return arithmetic(args, (numbers) => (numbers[0] ?? 0) / (numbers[1] ?? 1));
    case "$multiply":
      return arithmetic(args, (numbers) => numbers.reduce((product, value) => product * value, 1));
    case "$eq":
      return args[0] === args[1];
    case "$ifNull":
      return args[0] ?? args[1];
    default:
      throw new Error(`The test evaluator does not support ${operator}.`);
  }
}

function points(overrides: Document = {}): unknown {
  return evaluate(SESSION_POINTS_EXPRESSION, {
    sessionType: SESSION_TYPE.CONSULTATION,
    startTime: START,
    endTime: minutesAfterStart(30),
    ...overrides,
  });
}

describe("study points formula", () => {
  it("counts the minutes of a consultation", () => {
    expect(points()).toBe(30);
  });

  it("adds the extra minutes and subtracts the late minutes", () => {
    expect(points({ endTime: minutesAfterStart(45), extraConsulMinutes: 10, lateMinutes: 5 })).toBe(50);
  });

  it("does not count the duration of a class, only its lateness", () => {
    expect(points({ sessionType: SESSION_TYPE.CLASS, endTime: minutesAfterStart(90), lateMinutes: 5 })).toBe(-5);
  });

  it("does not lose a whole session when the end time is missing", () => {
    expect(points({ endTime: null })).toBe(0);
    expect(points({ endTime: null, extraConsulMinutes: 10, lateMinutes: 5 })).toBe(5);
  });

  it("never serializes a missing constant as null", () => {
    expect(JSON.stringify(SESSION_POINTS_EXPRESSION)).not.toContain("null");
  });
});

describe("study points pipeline", () => {
  const stages = readStages(buildStudyPointsPipeline(QUERY));

  it("only refers to fields that exist in the StudySession schema", () => {
    const groupStage = stages.find((stage) => "$group" in stage);
    const paths = collectFieldPaths(groupStage);

    // Tidak boleh lolos secara kosong: field penting HARUS ikut terkumpul.
    expect(paths).toEqual(
      expect.arrayContaining(["studentId", "sessionType", "startTime", "endTime", "extraConsulMinutes", "lateMinutes"]),
    );
    expect(paths.filter((path) => StudySession.schema.path(path) === undefined)).toEqual([]);
  });

  it("filters only by fields that exist in the schema", () => {
    const matchStage = stages[0]?.$match as Record<string, unknown>;

    expect(Object.keys(matchStage).filter((path) => StudySession.schema.path(path) === undefined)).toEqual([]);
  });

  it("matches completed sessions of the given students, branches, and period first", () => {
    const matchStage = stages[0]?.$match as Record<string, { $in?: unknown[] } & Record<string, unknown>>;

    expect(matchStage.status).toBe(SESSION_STATUS.COMPLETED.id);
    expect(matchStage.branchCode?.$in).toEqual([BRANCH_ID.CPT, BRANCH_ID.CENTER]);
    expect(matchStage.studentId?.$in?.map(String)).toEqual([STUDENT_ID]);
    expect(matchStage.startTime).toEqual({ $gte: QUERY.range.start, $lte: QUERY.range.end });
  });

  it("ranks by whole minutes, breaks ties by id, drops empty totals, and limits the rows", () => {
    expect(stages.map((stage) => Object.keys(stage)[0])).toEqual([
      "$match", "$group", "$set", "$match", "$sort", "$limit",
    ]);
    expect(stages[3]?.$match).toEqual({ totalMinutes: { $gt: 0 } });
    expect(stages[4]?.$sort).toEqual({ totalMinutes: -1, _id: 1 });
    expect(stages[5]?.$limit).toBe(10);
  });
});

describe("resolveStudyPointsBranchCodes", () => {
  it("adds the legacy default branch for a single branch", () => {
    expect(resolveStudyPointsBranchCodes({ kind: "branch", branchCode: BRANCH_ID.KBY })).toEqual([
      BRANCH_ID.KBY, BRANCH_ID.CENTER,
    ]);
  });

  it("lists every valid branch for all branches, so the branch-prefixed index still applies", () => {
    expect(resolveStudyPointsBranchCodes({ kind: "all" })).toEqual(Object.values(BRANCH_ID));
  });
});