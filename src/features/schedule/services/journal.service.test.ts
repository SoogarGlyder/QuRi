import { beforeEach, describe, expect, it, vi } from "vitest";

import { SESSION_STATUS } from "@/features/attendance/constants/attendance.const";
import type { JournalContent, JournalEntry } from "@/features/schedule/schemas/journal.schema";
import type { ScheduleRecord } from "@/features/schedule/repositories/schedule.repository";
import { loadJournal, saveJournal } from "@/features/schedule/services/journal.service";
import type { ScheduleActor } from "@/features/schedule/services/schedule-policy.service";
import { BRANCH_ID } from "@/features/users/constants/branch.const";
import { TEACHER_RANK, USER_ROLE } from "@/features/users/constants/users.const";

const mocks = vi.hoisted(() => ({
  findScheduleById: vi.fn(),
  saveScheduleJournalContent: vi.fn(),
  findActiveStudentsInClass: vi.fn(),
  findSessionsForSchedule: vi.fn(),
  patchScheduleSessions: vi.fn(),
  upsertManualAttendance: vi.fn(),
}));

vi.mock("@/features/schedule/repositories/schedule.repository", () => ({
  findScheduleById: mocks.findScheduleById,
  saveScheduleJournalContent: mocks.saveScheduleJournalContent,
}));
vi.mock("@/features/users", () => ({ findActiveStudentsInClass: mocks.findActiveStudentsInClass }));
vi.mock("@/features/attendance", async () => ({
  compareSessionPriority: (
    await import("@/features/attendance/services/attendance-calculator.service")
  ).compareSessionPriority,
  splitLegacyStatus: (await import("@/features/attendance/services/legacy-status.service"))
    .splitLegacyStatus,
  findSessionsForSchedule: mocks.findSessionsForSchedule,
  patchScheduleSessions: mocks.patchScheduleSessions,
  upsertManualAttendance: mocks.upsertManualAttendance,
}));

const BRANCH = BRANCH_ID.CPT;
const NOW = new Date("2026-10-05T09:00:00.000Z"); // 16:00 WIB pada hari kelas
const STARTS_AT = new Date("2026-10-05T07:30:00.000Z"); // 14:30 WIB
const ENDS_AT = new Date("2026-10-05T09:00:00.000Z"); // 16:00 WIB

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

const OWNER: ScheduleActor = {
  userId: "teacher-1",
  role: USER_ROLE.TEACHER.id,
  rank: TEACHER_RANK.FULL_TIME,
  branchCode: BRANCH,
  assignedClasses: [],
};
const ADMIN: ScheduleActor = { ...OWNER, userId: "admin-1", role: USER_ROLE.ADMIN.id, rank: undefined };
const OTHER_TEACHER: ScheduleActor = { ...OWNER, userId: "teacher-2" };

const STUDENT_ONE = { id: "s1", name: "Budi", participantId: "P1" };
const STUDENT_TWO = { id: "s2", name: "Ani", participantId: "P2" };

const CONTENT: JournalContent = { chapter: "Bab 1", subChapter: "", boardGallery: [], groupPhoto: null };

function buildRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "row-1",
    studentId: "s1",
    status: SESSION_STATUS.COMPLETED.id,
    startTime: STARTS_AT,
    endTime: ENDS_AT,
    lateMinutes: 0,
    extraConsulMinutes: 0,
    testScore: null,
    notes: null,
    earnedExp: 50,
    isLinked: true,
    ...overrides,
  };
}

function entry(overrides: Partial<JournalEntry> = {}): JournalEntry {
  return {
    studentId: "s1",
    sessionId: null,
    status: null,
    notes: undefined,
    testScore: undefined,
    extraConsulMinutes: undefined,
    ...overrides,
  };
}

function save(actor: ScheduleActor, entries: readonly JournalEntry[], now: Date = NOW) {
  return saveJournal(actor, { scheduleId: "sch-1", content: CONTENT, entries }, now);
}

describe("journal service", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.findScheduleById.mockResolvedValue(SCHEDULE);
    mocks.saveScheduleJournalContent.mockResolvedValue(true);
    mocks.findActiveStudentsInClass.mockResolvedValue([STUDENT_ONE, STUDENT_TWO]);
    mocks.findSessionsForSchedule.mockResolvedValue([]);
    mocks.patchScheduleSessions.mockResolvedValue(0);
    mocks.upsertManualAttendance.mockResolvedValue({ wasCreated: true });
  });

  describe("loadJournal", () => {
    it("reports a missing schedule and denies teachers who do not own it", async () => {
      mocks.findScheduleById.mockResolvedValueOnce(null);
      expect(await loadJournal(OWNER, "sch-1")).toEqual({ status: "not_found" });

      expect(await loadJournal(OTHER_TEACHER, "sch-1")).toEqual({ status: "denied" });
      expect(mocks.findActiveStudentsInClass).not.toHaveBeenCalled();
    });

    it("lists only the active students of the schedule's class and branch", async () => {
      await loadJournal(OWNER, "sch-1");

      expect(mocks.findActiveStudentsInClass).toHaveBeenCalledWith({ branchCode: BRANCH, studentClass: "10-1" });
      expect(mocks.findSessionsForSchedule).toHaveBeenCalledWith(
        expect.objectContaining({ scheduleId: "sch-1", subjectName: "Matematika", studentIds: ["s1", "s2"] }),
      );
    });

    it("shows students without a session as not attended and reads legacy status text", async () => {
      mocks.findSessionsForSchedule.mockResolvedValue([
        buildRow({ status: "sakit (demam)", notes: null, earnedExp: 0, testScore: 80 }),
      ]);

      const outcome = await loadJournal(ADMIN, "sch-1");

      expect(outcome.status).toBe("ok");
      if (outcome.status !== "ok") return;
      expect(outcome.detail.studentData).toEqual([
        expect.objectContaining({ studentId: "s1", attendanceStatus: "sakit", notes: "demam", testScore: 80, sessionId: "row-1" }),
        expect.objectContaining({ studentId: "s2", attendanceStatus: "belum absen", sessionId: null, testScore: "" }),
      ]);
    });

    it("prefers the completed session when a student has several", async () => {
      mocks.findSessionsForSchedule.mockResolvedValue([
        buildRow({ id: "ongoing", status: SESSION_STATUS.ONGOING.id }),
        buildRow({ id: "done", status: SESSION_STATUS.COMPLETED.id }),
      ]);

      const outcome = await loadJournal(ADMIN, "sch-1");

      expect(outcome.status === "ok" && outcome.detail.studentData[0]?.sessionId).toBe("done");
    });
  });

  describe("saveJournal", () => {
    it("refuses everything for someone who may not write, before touching the database", async () => {
      expect(await save(OTHER_TEACHER, [])).toEqual({ status: "denied" });
      expect(mocks.saveScheduleJournalContent).not.toHaveBeenCalled();
    });

    it("refuses journals for days that have not happened yet", async () => {
      const yesterday = new Date("2026-10-04T09:00:00.000Z");

      expect(await save(OWNER, [], yesterday)).toEqual({ status: "future_schedule" });
      expect(mocks.saveScheduleJournalContent).not.toHaveBeenCalled();
    });

    it("refuses a schedule whose times are malformed", async () => {
      mocks.findScheduleById.mockResolvedValue({ ...SCHEDULE, startTime: "8:00" });

      expect(await save(OWNER, [])).toEqual({ status: "invalid_schedule_time" });
    });

    it("saves the content even without student entries", async () => {
      expect(await save(OWNER, [])).toEqual({
        status: "saved",
        result: { updatedCount: 0, createdCount: 0, skipped: [] },
      });
      expect(mocks.saveScheduleJournalContent).toHaveBeenCalledWith("sch-1", BRANCH, CONTENT);
      expect(mocks.findActiveStudentsInClass).not.toHaveBeenCalled();
    });

    it("skips students outside the class and repeated entries for the same student", async () => {
      mocks.patchScheduleSessions.mockResolvedValue(1);
      mocks.findSessionsForSchedule.mockResolvedValue([buildRow()]);

      const outcome = await save(OWNER, [
        entry({ studentId: "s1", testScore: 80 }),
        entry({ studentId: "s1", testScore: 10 }),
        entry({ studentId: "stranger", testScore: 90 }),
      ]);

      expect(outcome).toMatchObject({
        status: "saved",
        result: {
          skipped: [
            { studentId: "s1", reason: "DUPLICATE_ENTRY" },
            { studentId: "stranger", reason: "NOT_IN_CLASS" },
          ],
        },
      });
      expect(mocks.patchScheduleSessions).toHaveBeenCalledWith([
        { sessionId: "row-1", studentId: "s1", testScore: 80 },
      ]);
    });

    it("does not let an admin entry reach a session that does not belong to the schedule", async () => {
      mocks.findSessionsForSchedule.mockResolvedValue([buildRow()]);

      const outcome = await save(ADMIN, [
        entry({ studentId: null, sessionId: "somebody-elses-session", testScore: 100 }),
      ]);

      expect(outcome).toMatchObject({
        result: { skipped: [{ studentId: null, reason: "UNKNOWN_SESSION" }] },
      });
      expect(mocks.patchScheduleSessions).toHaveBeenCalledWith([]);
    });

    it("keeps the score but locks the status of a session that already granted experience", async () => {
      mocks.findSessionsForSchedule.mockResolvedValue([buildRow({ status: SESSION_STATUS.COMPLETED.id, earnedExp: 50 })]);

      const outcome = await save(OWNER, [
        entry({ status: SESSION_STATUS.ALPA.id, notes: "salah input", testScore: 70 }),
      ]);

      expect(outcome).toMatchObject({ result: { skipped: [{ studentId: "s1", reason: "STATUS_LOCKED" }] } });
      expect(mocks.patchScheduleSessions).toHaveBeenCalledWith([
        { sessionId: "row-1", studentId: "s1", notes: "salah input", testScore: 70 },
      ]);
    });

    it("locks the status of a running session too", async () => {
      mocks.findSessionsForSchedule.mockResolvedValue([buildRow({ status: SESSION_STATUS.ONGOING.id, earnedExp: 0 })]);

      const outcome = await save(OWNER, [entry({ status: SESSION_STATUS.SICK.id })]);

      expect(outcome).toMatchObject({ result: { skipped: [{ reason: "STATUS_LOCKED" }] } });
      expect(mocks.patchScheduleSessions).toHaveBeenCalledWith([]);
    });

    it("does not flag a status that the form sends back unchanged", async () => {
      mocks.findSessionsForSchedule.mockResolvedValue([buildRow({ status: SESSION_STATUS.COMPLETED.id, earnedExp: 50 })]);

      const outcome = await save(OWNER, [entry({ status: SESSION_STATUS.COMPLETED.id, testScore: 90 })]);

      expect(outcome).toMatchObject({ result: { skipped: [] } });
      expect(mocks.patchScheduleSessions).toHaveBeenCalledWith([
        { sessionId: "row-1", studentId: "s1", testScore: 90 },
      ]);
    });

    it("lets a session without experience change status, and gives a manual 'selesai' the class end time", async () => {
      mocks.findSessionsForSchedule.mockResolvedValue([buildRow({ status: SESSION_STATUS.ALPA.id, earnedExp: 0, endTime: STARTS_AT })]);

      await save(OWNER, [entry({ status: SESSION_STATUS.COMPLETED.id })]);

      expect(mocks.patchScheduleSessions).toHaveBeenCalledWith([
        { sessionId: "row-1", studentId: "s1", status: SESSION_STATUS.COMPLETED.id, endTime: ENDS_AT },
      ]);
    });

    it("creates the missing attendance record with the schedule's branch, link, and the student's own name", async () => {
      await save(OWNER, [entry({ studentId: "s2", status: SESSION_STATUS.SICK.id, notes: "demam", testScore: 75 })]);

      expect(mocks.upsertManualAttendance).toHaveBeenCalledWith({
        branchCode: BRANCH,
        studentId: "s2",
        studentName: "Ani",
        scheduleId: "sch-1",
        subjectName: "Matematika",
        startTime: STARTS_AT,
        endTime: STARTS_AT,
        status: SESSION_STATUS.SICK.id,
        notes: "demam",
        testScore: 75,
      });
    });

    it("counts created records, and ignores entries that have neither a session nor a status", async () => {
      const outcome = await save(OWNER, [
        entry({ studentId: "s1", status: SESSION_STATUS.COMPLETED.id }),
        entry({ studentId: "s2", testScore: 60 }),
      ]);

      expect(outcome).toMatchObject({ result: { createdCount: 1, skipped: [] } });
      expect(mocks.upsertManualAttendance).toHaveBeenCalledTimes(1);
    });

    it("applies extra consultation minutes only for editors of admin data", async () => {
      mocks.findSessionsForSchedule.mockResolvedValue([buildRow()]);

      await save(OWNER, [entry({ extraConsulMinutes: 120 })]);
      expect(mocks.patchScheduleSessions).toHaveBeenLastCalledWith([]);

      await save(ADMIN, [entry({ extraConsulMinutes: 120 })]);
      expect(mocks.patchScheduleSessions).toHaveBeenLastCalledWith([
        { sessionId: "row-1", studentId: "s1", extraConsulMinutes: 120 },
      ]);
    });
  });
});