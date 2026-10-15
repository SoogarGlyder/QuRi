import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  createSchedule,
  deleteSchedule,
  updateSchedule,
} from "@/features/schedule/services/schedule-management.service";
import type { ScheduleRecord } from "@/features/schedule/repositories/schedule.repository";
import type { ScheduleUpdateInput } from "@/features/schedule/schemas/schedule.schema";
import type { ScheduleActor } from "@/features/schedule/services/schedule-policy.service";
import { BRANCH_ID } from "@/features/users/constants/branch.const";
import { TEACHER_RANK, USER_ROLE } from "@/features/users/constants/users.const";

const mocks = vi.hoisted(() => ({
  findTeacherByCodeOrName: vi.fn(),
  countSessionsOfSchedule: vi.fn(),
  findScheduleById: vi.fn(),
  findSchedulesInRange: vi.fn(),
  findOverlappingSchedules: vi.fn(),
  createScheduleRecord: vi.fn(),
  updateScheduleRecord: vi.fn(),
  deleteScheduleRecord: vi.fn(),
  warn: vi.fn(),
}));

vi.mock("@/core/observability/logger", () => ({
  createLogger: () => ({ info: vi.fn(), warn: mocks.warn, error: vi.fn() }),
}));
vi.mock("@/features/users", () => ({ findTeacherByCodeOrName: mocks.findTeacherByCodeOrName }));
vi.mock("@/features/attendance", () => ({ countSessionsOfSchedule: mocks.countSessionsOfSchedule }));
vi.mock("@/features/schedule/repositories/schedule.repository", () => ({
  findScheduleById: mocks.findScheduleById,
  findSchedulesInRange: mocks.findSchedulesInRange,
  findOverlappingSchedules: mocks.findOverlappingSchedules,
  createScheduleRecord: mocks.createScheduleRecord,
  updateScheduleRecord: mocks.updateScheduleRecord,
  deleteScheduleRecord: mocks.deleteScheduleRecord,
}));

const BRANCH = BRANCH_ID.CPT;
const ADMIN: ScheduleActor = {
  userId: "admin-1",
  role: USER_ROLE.ADMIN.id,
  rank: undefined,
  branchCode: BRANCH,
  assignedClasses: [],
};
const SUPER_ADMIN: ScheduleActor = { ...ADMIN, branchCode: BRANCH_ID.CENTER };
const HOMEROOM: ScheduleActor = { ...ADMIN, role: USER_ROLE.TEACHER.id, rank: TEACHER_RANK.HOMEROOM };

const TEACHER = { id: "teacher-1", name: "Bu Sari", teacherCode: "SARI01", branchCode: BRANCH };

const SCHEDULE: ScheduleRecord = {
  id: "sch-1",
  branchCode: BRANCH,
  teacherId: "teacher-1",
  teacherName: "Bu Sari",
  teacherCode: "SARI01",
  date: new Date("2026-10-05T00:00:00.000Z"),
  targetClass: "10-1",
  subjectName: "Matematika",
  meetingNumber: 3,
  startTime: "14:30",
  endTime: "16:00",
  chapter: null,
  subChapter: null,
  boardGallery: [],
  groupPhoto: null,
};

const CREATE_INPUT = {
  teacher: "SARI01",
  date: "2026-10-05",
  subjectName: "Matematika",
  targetClass: "10-1",
  startTime: "14:30",
  endTime: "16:00",
  meetingNumber: 3,
};

function updateInput(overrides: Partial<ScheduleUpdateInput>): ScheduleUpdateInput {
  return {
    date: undefined,
    subjectName: undefined,
    targetClass: undefined,
    teacher: undefined,
    startTime: undefined,
    endTime: undefined,
    ...overrides,
  };
}

describe("schedule management service", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.findTeacherByCodeOrName.mockResolvedValue({ status: "found", teacher: TEACHER });
    mocks.findOverlappingSchedules.mockResolvedValue([]);
    mocks.findScheduleById.mockResolvedValue(SCHEDULE);
    mocks.countSessionsOfSchedule.mockResolvedValue(0);
    mocks.createScheduleRecord.mockResolvedValue({ id: "sch-new" });
    mocks.updateScheduleRecord.mockResolvedValue(true);
    mocks.deleteScheduleRecord.mockResolvedValue(true);
  });

  describe("createSchedule", () => {
    it.each([
      [{ status: "not_found" }, "teacher_not_found"],
      [{ status: "ambiguous" }, "teacher_ambiguous"],
    ])("reports %j as %s without creating anything", async (lookup, expected) => {
      mocks.findTeacherByCodeOrName.mockResolvedValue(lookup);

      expect(await createSchedule(ADMIN, CREATE_INPUT)).toEqual({ status: expected });
      expect(mocks.createScheduleRecord).not.toHaveBeenCalled();
    });

    it("refuses a teacher that has no teacher code", async () => {
      mocks.findTeacherByCodeOrName.mockResolvedValue({ status: "found", teacher: { ...TEACHER, teacherCode: null } });

      expect(await createSchedule(ADMIN, CREATE_INPUT)).toEqual({ status: "teacher_without_code" });
    });

    it("looks teachers up only by code, inside the actor's branch", async () => {
      await createSchedule(ADMIN, CREATE_INPUT);

      expect(mocks.findTeacherByCodeOrName).toHaveBeenCalledWith({
        keyword: "SARI01",
        branchFilter: { branchCode: BRANCH },
        allowNameMatch: false,
      });
    });

    it("blocks a schedule that overlaps another one of the same class and day", async () => {
      mocks.findOverlappingSchedules.mockResolvedValue([SCHEDULE]);

      expect(await createSchedule(ADMIN, CREATE_INPUT)).toEqual({ status: "class_overlap" });
      expect(mocks.createScheduleRecord).not.toHaveBeenCalled();
    });

    it("stores the TEACHER's branch, even when a super admin creates it", async () => {
      mocks.findTeacherByCodeOrName.mockResolvedValue({
        status: "found",
        teacher: { ...TEACHER, branchCode: BRANCH_ID.KBY },
      });

      const outcome = await createSchedule(SUPER_ADMIN, CREATE_INPUT);

      expect(outcome).toMatchObject({ status: "created", branchCode: BRANCH_ID.KBY, scheduleId: "sch-new" });
      expect(mocks.createScheduleRecord).toHaveBeenCalledWith(
        expect.objectContaining({ branchCode: BRANCH_ID.KBY, teacherId: "teacher-1", teacherCode: "SARI01" }),
      );
      expect(mocks.findTeacherByCodeOrName).toHaveBeenCalledWith(
        expect.objectContaining({ branchFilter: {} }),
      );
    });

    it("warns, but does not block, when the teacher already teaches at that time", async () => {
      mocks.findOverlappingSchedules.mockImplementation(async ({ scope }: { scope: object }) =>
        "teacherId" in scope ? [SCHEDULE] : [],
      );

      expect(await createSchedule(ADMIN, CREATE_INPUT)).toMatchObject({ status: "created" });
      expect(mocks.warn).toHaveBeenCalledTimes(1);
    });
  });

  describe("updateSchedule", () => {
    it("rejects a missing schedule and one of another branch or without edit rights", async () => {
      mocks.findScheduleById.mockResolvedValueOnce(null);
      expect(await updateSchedule(ADMIN, "sch-1", updateInput({ startTime: "15:00", endTime: "16:30" }))).toEqual({ status: "not_found" });

      expect(await updateSchedule({ ...ADMIN, branchCode: BRANCH_ID.KBY }, "sch-1", updateInput({ startTime: "15:00", endTime: "16:30" }))).toEqual({ status: "denied" });
      expect(await updateSchedule(HOMEROOM, "sch-1", updateInput({ startTime: "15:00", endTime: "16:30" }))).toEqual({ status: "denied" });
      expect(mocks.updateScheduleRecord).not.toHaveBeenCalled();
    });

    it("keeps date, subject, and class fixed once attendance exists", async () => {
      mocks.countSessionsOfSchedule.mockResolvedValue(4);

      expect(await updateSchedule(ADMIN, "sch-1", updateInput({ date: "2026-10-06" }))).toEqual({
        status: "has_attendance",
        sessionCount: 4,
      });
      expect(mocks.updateScheduleRecord).not.toHaveBeenCalled();
    });

    it("lets the times change even when attendance exists, without counting sessions", async () => {
      mocks.countSessionsOfSchedule.mockResolvedValue(4);

      const outcome = await updateSchedule(ADMIN, "sch-1", updateInput({ startTime: "15:00", endTime: "16:30" }));

      expect(outcome).toEqual({ status: "updated", changedFields: ["startTime", "endTime"] });
      expect(mocks.countSessionsOfSchedule).not.toHaveBeenCalled();
    });

    it("rejects an end time that is not after the effective start time", async () => {
      expect(await updateSchedule(ADMIN, "sch-1", updateInput({ endTime: "14:00" }))).toEqual({ status: "invalid_time_range" });
    });

    it("sends only the fields that really differ, and reports an unchanged update", async () => {
      expect(await updateSchedule(ADMIN, "sch-1", updateInput({ date: "2026-10-05", subjectName: "Matematika" }))).toEqual({ status: "unchanged" });

      await updateSchedule(ADMIN, "sch-1", updateInput({ targetClass: "10-2", subjectName: "Matematika" }));

      expect(mocks.updateScheduleRecord).toHaveBeenCalledWith("sch-1", BRANCH, { targetClass: "10-2" });
    });

    it("excludes the schedule itself when it looks for overlaps, with the new placement", async () => {
      await updateSchedule(ADMIN, "sch-1", updateInput({ targetClass: "10-2" }));

      expect(mocks.findOverlappingSchedules).toHaveBeenCalledWith(
        expect.objectContaining({
          scope: { branchCode: BRANCH, targetClass: "10-2" },
          excludeScheduleId: "sch-1",
          startTime: "14:30",
          endTime: "16:00",
        }),
      );
    });

    it("blocks a change that would overlap another schedule", async () => {
      mocks.findOverlappingSchedules.mockResolvedValue([{ ...SCHEDULE, id: "sch-2" }]);

      expect(await updateSchedule(ADMIN, "sch-1", updateInput({ startTime: "15:00", endTime: "16:30" }))).toEqual({ status: "class_overlap" });
    });

    it("changes the teacher together with the name and code, but never across branches", async () => {
      const replacement = { id: "teacher-2", name: "Pak Budi", teacherCode: "BUDI01", branchCode: BRANCH };
      mocks.findTeacherByCodeOrName.mockResolvedValue({ status: "found", teacher: replacement });

      const outcome = await updateSchedule(ADMIN, "sch-1", updateInput({ teacher: "BUDI01" }));

      expect(outcome).toEqual({ status: "updated", changedFields: ["teacher"] });
      expect(mocks.updateScheduleRecord).toHaveBeenCalledWith("sch-1", BRANCH, {
        teacher: { id: "teacher-2", name: "Pak Budi", code: "BUDI01" },
      });

      mocks.findTeacherByCodeOrName.mockResolvedValue({
        status: "found",
        teacher: { ...replacement, branchCode: BRANCH_ID.KBY },
      });
      expect(await updateSchedule(ADMIN, "sch-1", updateInput({ teacher: "BUDI01" }))).toEqual({ status: "teacher_branch_mismatch" });
    });

    it("treats naming the current teacher again as no change", async () => {
      expect(await updateSchedule(ADMIN, "sch-1", updateInput({ teacher: "SARI01" }))).toEqual({ status: "unchanged" });
    });
  });

  describe("deleteSchedule", () => {
    it("never deletes a schedule that has attendance records", async () => {
      mocks.countSessionsOfSchedule.mockResolvedValue(2);

      expect(await deleteSchedule(ADMIN, "sch-1")).toEqual({ status: "has_attendance", sessionCount: 2 });
      expect(mocks.deleteScheduleRecord).not.toHaveBeenCalled();
    });

    it("deletes an unused schedule inside its own branch only", async () => {
      expect(await deleteSchedule(ADMIN, "sch-1")).toEqual({ status: "deleted" });
      expect(mocks.deleteScheduleRecord).toHaveBeenCalledWith("sch-1", BRANCH);

      expect(await deleteSchedule({ ...ADMIN, branchCode: BRANCH_ID.KBY }, "sch-1")).toEqual({ status: "denied" });
    });
  });
});