import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AuthContext } from "@/features/auth/services/guard.service";
import {
  ATTEMPT_STATUS,
  QUIZ_STATUS,
  RADAR_STATUS,
} from "@/features/cbt/constants/cbt.const";
import {
  buildRadarRow,
  forceSubmitQuizForStudent,
  loadQuizRadar,
  resetQuizForStudent,
} from "@/features/cbt/services/quiz-monitoring.service";
import { BRANCH_ID } from "@/features/users/constants/branch.const";
import { TEACHER_RANK, USER_ROLE } from "@/features/users/constants/users.const";

const mocks = vi.hoisted(() => ({
  fakeSession: { id: "transaction-session" },
  findScheduleForAttendance: vi.fn(),
  findActiveStudentsInClass: vi.fn(),
  decrementTotalExp: vi.fn(),
  setScheduleTestScore: vi.fn(),
  closeAttempt: vi.fn(),
  deleteAttempt: vi.fn(),
  findAttempt: vi.fn(),
  findAttemptsOfQuiz: vi.fn(),
  createResult: vi.fn(),
  deleteResult: vi.fn(),
  findResult: vi.fn(),
  findResultsOfQuiz: vi.fn(),
  findClassQuizSummaryBySchedule: vi.fn(),
  findQuizById: vi.fn(),
}));

vi.mock("@/core/infrastructure/database/transaction", () => ({
  runInTransaction: async (work: (session: unknown) => Promise<unknown>) => work(mocks.fakeSession),
}));
vi.mock("@/features/schedule", async () => {
  const policy = await import("@/features/schedule/services/schedule-policy.service");

  return {
    findScheduleForAttendance: mocks.findScheduleForAttendance,
    canEditScheduleContent: policy.canWriteJournal,
    canReadScheduleContent: policy.canReadJournal,
  };
});
vi.mock("@/features/users", () => ({
  findActiveStudentsInClass: mocks.findActiveStudentsInClass,
  decrementTotalExp: mocks.decrementTotalExp,
}));
vi.mock("@/features/attendance", () => ({ setScheduleTestScore: mocks.setScheduleTestScore }));
vi.mock("@/features/cbt/repositories/quiz-attempt.repository", () => ({
  closeAttempt: mocks.closeAttempt,
  deleteAttempt: mocks.deleteAttempt,
  findAttempt: mocks.findAttempt,
  findAttemptsOfQuiz: mocks.findAttemptsOfQuiz,
}));
vi.mock("@/features/cbt/repositories/quiz-result.repository", () => ({
  createResult: mocks.createResult,
  deleteResult: mocks.deleteResult,
  findResult: mocks.findResult,
  findResultsOfQuiz: mocks.findResultsOfQuiz,
}));
vi.mock("@/features/cbt/repositories/quiz.repository", () => ({
  findClassQuizSummaryBySchedule: mocks.findClassQuizSummaryBySchedule,
  findQuizById: mocks.findQuizById,
}));

const BRANCH = BRANCH_ID.CPT;
const NOW = new Date("2026-10-05T07:00:00.000Z");

const OWNER: AuthContext = {
  userId: "teacher-1",
  role: USER_ROLE.TEACHER.id,
  rank: TEACHER_RANK.FULL_TIME,
  branchCode: BRANCH,
  assignedClasses: [],
};
const OTHER_TEACHER: AuthContext = { ...OWNER, userId: "teacher-2" };

const SCHEDULE = {
  id: "sch-1",
  branchCode: BRANCH,
  teacherId: "teacher-1",
  date: new Date("2026-10-05T00:00:00.000Z"),
  targetClass: "10-1",
  subjectName: "Matematika",
  startTime: "14:30",
  endTime: "16:00",
};

const STUDENT = { id: "s1", name: "Budi", participantId: "P1" };
const OTHER_STUDENT = { id: "s2", name: "Ani", participantId: "P2" };

function buildAttempt(overrides: Record<string, unknown> = {}) {
  return {
    id: "att-1",
    quizId: "quiz-1",
    studentId: "s1",
    status: ATTEMPT_STATUS.RUNNING,
    startedAt: NOW,
    expiresAt: new Date(NOW.getTime() + 600_000),
    questionOrder: [],
    ...overrides,
  };
}

describe("buildRadarRow", () => {
  const AFTER_DEADLINE = new Date(NOW.getTime() + 11 * 60_000);

  it("shows a stored result with its score", () => {
    expect(buildRadarRow(STUDENT, { studentId: "s1", score: 80, status: QUIZ_STATUS.COMPLETED }, undefined, NOW)).toEqual({
      id: "s1", name: "Budi", status: RADAR_STATUS.DONE, score: 80, violations: 0,
    });
  });

  it("shows students without an attempt as not started", () => {
    expect(buildRadarRow(STUDENT, undefined, undefined, NOW)).toMatchObject({ status: RADAR_STATUS.NOT_STARTED, score: null });
  });

  it("shows a running attempt as working, until its deadline passes", () => {
    expect(buildRadarRow(STUDENT, undefined, buildAttempt(), NOW)).toMatchObject({ status: RADAR_STATUS.WORKING, score: null });
    expect(buildRadarRow(STUDENT, undefined, buildAttempt(), AFTER_DEADLINE)).toMatchObject({ status: RADAR_STATUS.DONE, score: 0 });
  });

  it("shows a closed attempt without a result as done with score zero", () => {
    expect(buildRadarRow(STUDENT, undefined, buildAttempt({ status: ATTEMPT_STATUS.EXPIRED }), NOW)).toMatchObject({
      status: RADAR_STATUS.DONE,
      score: 0,
    });
  });
});

describe("quiz monitoring service", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.findScheduleForAttendance.mockResolvedValue(SCHEDULE);
    mocks.findClassQuizSummaryBySchedule.mockResolvedValue({ id: "quiz-1" });
    mocks.findActiveStudentsInClass.mockResolvedValue([STUDENT, OTHER_STUDENT]);
    mocks.findResult.mockResolvedValue(null);
    mocks.findAttempt.mockResolvedValue(null);
    mocks.closeAttempt.mockResolvedValue(true);
    mocks.createResult.mockResolvedValue(undefined);
    mocks.deleteResult.mockResolvedValue(null);
    mocks.deleteAttempt.mockResolvedValue(false);
  });

  describe("loadQuizRadar", () => {
    it("denies a teacher who does not own the schedule", async () => {
      expect(await loadQuizRadar(OTHER_TEACHER, "sch-1", NOW)).toEqual({ status: "denied" });
      expect(mocks.findActiveStudentsInClass).not.toHaveBeenCalled();
    });

    it("builds one row per active student from results and attempts", async () => {
      mocks.findResultsOfQuiz.mockResolvedValue([{ studentId: "s1", score: 80, status: QUIZ_STATUS.COMPLETED }]);
      mocks.findAttemptsOfQuiz.mockResolvedValue([buildAttempt({ studentId: "s2" })]);

      const outcome = await loadQuizRadar(OWNER, "sch-1", NOW);

      expect(outcome.status === "ok" && outcome.rows.map(({ id, status }) => [id, status])).toEqual([
        ["s1", RADAR_STATUS.DONE],
        ["s2", RADAR_STATUS.WORKING],
      ]);
    });

    it("lists everyone as not started when the schedule has no quiz", async () => {
      mocks.findClassQuizSummaryBySchedule.mockResolvedValue(null);

      const outcome = await loadQuizRadar(OWNER, "sch-1", NOW);

      expect(outcome.status === "ok" && outcome.rows.every(({ status }) => status === RADAR_STATUS.NOT_STARTED)).toBe(true);
      expect(mocks.findResultsOfQuiz).not.toHaveBeenCalled();
    });
  });

  describe("resetQuizForStudent", () => {
    it("denies a teacher who does not own the schedule, and reports a schedule without a quiz", async () => {
      expect(await resetQuizForStudent(OTHER_TEACHER, "sch-1", "s1")).toEqual({ status: "denied" });

      mocks.findClassQuizSummaryBySchedule.mockResolvedValue(null);
      expect(await resetQuizForStudent(OWNER, "sch-1", "s1")).toEqual({ status: "no_quiz" });
    });

    it("removes the result and the attempt, takes the experience back, and clears the score, in one transaction", async () => {
      mocks.deleteResult.mockResolvedValue({ totalExpEarned: 60 });
      mocks.deleteAttempt.mockResolvedValue(true);

      expect(await resetQuizForStudent(OWNER, "sch-1", "s1")).toEqual({ status: "reset", revertedExp: 60 });
      expect(mocks.deleteResult).toHaveBeenCalledWith("quiz-1", "s1", mocks.fakeSession);
      expect(mocks.decrementTotalExp).toHaveBeenCalledWith("s1", 60, mocks.fakeSession);
      expect(mocks.setScheduleTestScore).toHaveBeenCalledWith({
        scheduleId: "sch-1",
        studentId: "s1",
        testScore: null,
        session: mocks.fakeSession,
      });
    });

    it("clears a stuck attempt that never produced a result, without touching experience", async () => {
      mocks.deleteAttempt.mockResolvedValue(true);

      expect(await resetQuizForStudent(OWNER, "sch-1", "s1")).toEqual({ status: "reset", revertedExp: 0 });
      expect(mocks.decrementTotalExp).not.toHaveBeenCalled();
    });

    it("does nothing when there is neither a result nor an attempt", async () => {
      expect(await resetQuizForStudent(OWNER, "sch-1", "s1")).toEqual({ status: "nothing_to_reset" });
      expect(mocks.setScheduleTestScore).not.toHaveBeenCalled();
    });
  });

  describe("forceSubmitQuizForStudent", () => {
    beforeEach(() => {
      mocks.findQuizById.mockResolvedValue({ id: "quiz-1", questions: [{ id: "q1" }, { id: "q2" }] });
    });

    it("denies a teacher who does not own the schedule", async () => {
      expect(await forceSubmitQuizForStudent(OTHER_TEACHER, "sch-1", "s1", NOW)).toEqual({ status: "denied" });
    });

    it("refuses a student who is not in the class of the schedule", async () => {
      expect(await forceSubmitQuizForStudent(OWNER, "sch-1", "s9", NOW)).toEqual({ status: "not_in_class" });
      expect(mocks.createResult).not.toHaveBeenCalled();
    });

    it("closes the attempt, stores a zero result with the student's name from the database, and sets the score", async () => {
      mocks.findAttempt.mockResolvedValue(buildAttempt());

      expect(await forceSubmitQuizForStudent(OWNER, "sch-1", "s1", NOW)).toEqual({ status: "closed" });
      expect(mocks.closeAttempt).toHaveBeenCalledWith(
        expect.objectContaining({ attemptId: "att-1", status: ATTEMPT_STATUS.SUBMITTED, session: mocks.fakeSession }),
      );
      expect(mocks.createResult).toHaveBeenCalledWith(
        expect.objectContaining({
          quizId: "quiz-1",
          studentId: "s1",
          studentName: "Budi",
          branchCode: BRANCH,
          scheduleId: "sch-1",
          status: QUIZ_STATUS.COMPLETED,
          score: 0,
          totalExpEarned: 0,
          questionCount: 2,
        }),
        mocks.fakeSession,
      );
      expect(mocks.setScheduleTestScore).toHaveBeenCalledWith(
        expect.objectContaining({ scheduleId: "sch-1", studentId: "s1", testScore: 0 }),
      );
    });

    it("refuses a student that already has a result", async () => {
      mocks.findResult.mockResolvedValue({ id: "res-1" });

      expect(await forceSubmitQuizForStudent(OWNER, "sch-1", "s1", NOW)).toEqual({ status: "already_submitted" });
      expect(mocks.createResult).not.toHaveBeenCalled();
    });

    it("treats a duplicate result written at the same moment as already submitted", async () => {
      mocks.createResult.mockRejectedValue(Object.assign(new Error("duplicate key"), { code: 11000 }));

      expect(await forceSubmitQuizForStudent(OWNER, "sch-1", "s1", NOW)).toEqual({ status: "already_submitted" });
    });
  });
});