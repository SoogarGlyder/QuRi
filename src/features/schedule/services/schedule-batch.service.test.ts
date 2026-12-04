// schedule/services/schedule-batch.service.test.ts
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createSchedulesBatch } from "@/features/schedule/services/schedule-management.service";
import { BRANCH_ID } from "@/features/users/constants/branch.const";
import { USER_ROLE } from "@/features/users/constants/users.const";

const mocks = vi.hoisted(() => ({
  fakeSession: { id: "transaction-session" },
  findTeacherByCodeOrName: vi.fn(),
  findOverlappingSchedules: vi.fn(),
  createScheduleRecords: vi.fn(),
}));

vi.mock("@/core/observability/logger", () => ({ createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }) }));
vi.mock("@/core/infrastructure/database/transaction", () => ({
  runInTransaction: async (work: (session: unknown) => Promise<unknown>) => work(mocks.fakeSession),
}));
vi.mock("@/features/users", () => ({ findTeacherByCodeOrName: mocks.findTeacherByCodeOrName }));
vi.mock("@/features/attendance", () => ({ countSessionsOfSchedule: vi.fn() }));
vi.mock("@/features/cbt", () => ({ hasClassQuizActivity: vi.fn(), removeClassQuizOfSchedule: vi.fn() }));
vi.mock("@/features/schedule/repositories/schedule.repository", () => ({
  findOverlappingSchedules: mocks.findOverlappingSchedules,
  createScheduleRecords: mocks.createScheduleRecords,
}));

const ACTOR = { userId: "a1", role: USER_ROLE.ADMIN.id, rank: undefined, branchCode: BRANCH_ID.CPT, assignedClasses: [] } as const;
const TEACHER = { id: "t1", name: "Bu Sari", teacherCode: "SARI01", branchCode: BRANCH_ID.CPT };

function input(overrides: Record<string, unknown> = {}) {
  return {
    teacher: "sari01", date: "2026-10-05", subjectName: "Matematika", targetClass: "10-1",
    startTime: "14:30", endTime: "16:00", meetingNumber: 1, ...overrides,
  } as never;
}

describe("createSchedulesBatch", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.findTeacherByCodeOrName.mockResolvedValue({ status: "found", teacher: TEACHER });
    mocks.findOverlappingSchedules.mockResolvedValue([]);
    mocks.createScheduleRecords.mockImplementation(async (records: readonly unknown[]) => records.length);
  });

  it("looks up a teacher code once, whatever the case, and stores every row in one transaction", async () => {
    const outcome = await createSchedulesBatch(ACTOR, [input(), input({ teacher: "SARI01", targetClass: "10-2" })]);

    expect(mocks.findTeacherByCodeOrName).toHaveBeenCalledTimes(1);
    expect(mocks.createScheduleRecords).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({ branchCode: BRANCH_ID.CPT, teacherId: "t1" })]), mocks.fakeSession);
    expect(outcome).toEqual({ status: "created", savedCount: 2, branchCodes: [BRANCH_ID.CPT] });
  });

  it.each([
    ["not_found", "teacher_not_found"],
    ["ambiguous", "teacher_ambiguous"],
  ])("rejects an unresolved teacher (%s) with the row number, before writing anything", async (status, reason) => {
    mocks.findTeacherByCodeOrName.mockResolvedValueOnce({ status: "found", teacher: TEACHER }).mockResolvedValueOnce({ status });

    expect(await createSchedulesBatch(ACTOR, [input(), input({ teacher: "XYZ" })])).toEqual({ status: "rejected", rowNumber: 2, reason });
    expect(mocks.createScheduleRecords).not.toHaveBeenCalled();
  });

  it("rejects a teacher without a code", async () => {
    mocks.findTeacherByCodeOrName.mockResolvedValue({ status: "found", teacher: { ...TEACHER, teacherCode: null } });

    expect(await createSchedulesBatch(ACTOR, [input()])).toMatchObject({ status: "rejected", rowNumber: 1, reason: "teacher_without_code" });
  });

  it("rejects an overlap between two drafts without querying the database", async () => {
    const outcome = await createSchedulesBatch(ACTOR, [input(), input({ startTime: "15:00", endTime: "16:30" })]);

    expect(outcome).toEqual({ status: "rejected", rowNumber: 2, reason: "overlap_in_batch" });
    expect(mocks.findOverlappingSchedules).not.toHaveBeenCalled();
  });

  it("rejects a clash with an existing class schedule and writes nothing", async () => {
    mocks.findOverlappingSchedules.mockResolvedValueOnce([]).mockResolvedValueOnce([{ id: "existing" }]);

    const outcome = await createSchedulesBatch(ACTOR, [input(), input({ targetClass: "10-2" })]);

    expect(outcome).toEqual({ status: "rejected", rowNumber: 2, reason: "class_overlap" });
    expect(mocks.createScheduleRecords).not.toHaveBeenCalled();
  });
});