import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AuthContext } from "@/features/auth/services/guard.service";
import {
  ATTEMPT_STATUS,
  QUESTION_TYPE,
  QUIZ_CATEGORY,
  QUIZ_STATUS,
  QUIZ_TARGET_TYPE,
} from "@/features/cbt/constants/cbt.const";
import {
  startQuizAttempt,
  submitQuizAttempt,
} from "@/features/cbt/services/quiz-attempt.service";
import { BRANCH_ID } from "@/features/users/constants/branch.const";
import { USER_ROLE } from "@/features/users/constants/users.const";

const mocks = vi.hoisted(() => ({
  fakeSession: { id: "transaction-session" },
  hasPresentSession: vi.fn(),
  findAttempt: vi.fn(),
  createAttempt: vi.fn(),
  closeAttempt: vi.fn(),
  findResult: vi.fn(),
  createResult: vi.fn(),
  findQuizById: vi.fn(),
  findScheduleForAttendance: vi.fn(),
  findStudentProfileById: vi.fn(),
  incrementTotalExp: vi.fn(),
}));

vi.mock("@/core/infrastructure/database/transaction", () => ({
  runInTransaction: async (work: (session: unknown) => Promise<unknown>) => work(mocks.fakeSession),
}));
vi.mock("@/features/attendance", () => ({ hasPresentSession: mocks.hasPresentSession }));
vi.mock("@/features/cbt/repositories/quiz-attempt.repository", () => ({
  findAttempt: mocks.findAttempt,
  createAttempt: mocks.createAttempt,
  closeAttempt: mocks.closeAttempt,
}));
vi.mock("@/features/cbt/repositories/quiz-result.repository", () => ({
  findResult: mocks.findResult,
  createResult: mocks.createResult,
}));
vi.mock("@/features/cbt/repositories/quiz.repository", () => ({ findQuizById: mocks.findQuizById }));
vi.mock("@/features/schedule", () => ({ findScheduleForAttendance: mocks.findScheduleForAttendance }));
vi.mock("@/features/users", () => ({
  findStudentProfileById: mocks.findStudentProfileById,
  incrementTotalExp: mocks.incrementTotalExp,
}));

const BRANCH = BRANCH_ID.CPT;
const NOW = new Date("2026-10-05T07:00:00.000Z"); // 14:00 WIB
const TEN_MINUTES_MS = 10 * 60_000;

const STUDENT: AuthContext = {
  userId: "s1",
  role: USER_ROLE.STUDENT.id,
  rank: undefined,
  branchCode: BRANCH,
  assignedClasses: [],
};

function minutesAfter(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60_000);
}

function buildQuestion(id: string, key: string) {
  return {
    id,
    questionType: QUESTION_TYPE.MULTIPLE_CHOICE,
    questionText: `Soal ${id}`,
    imageUrl: null,
    options: [{ label: "A", text: "satu" }, { label: "B", text: "dua" }],
    correctAnswers: [key],
    expWeight: 20,
    explanation: "kunci pembahasan",
  };
}

function buildQuiz(overrides: Record<string, unknown> = {}) {
  return {
    id: "quiz-1",
    category: QUIZ_CATEGORY.INDEPENDENT,
    isActive: true,
    branchCode: BRANCH,
    scheduleId: null,
    targetType: QUIZ_TARGET_TYPE.CLASS,
    target: "10-1",
    title: "Kuis Harian",
    creatorId: "t1",
    creatorName: "Kak Sari",
    sourceBankId: null,
    randomizeQuestions: false,
    randomizeOptions: false,
    durationMinutes: 10,
    questions: [buildQuestion("q1", "A"), buildQuestion("q2", "B")],
    ...overrides,
  };
}

function buildAttempt(overrides: Record<string, unknown> = {}) {
  return {
    id: "att-1",
    quizId: "quiz-1",
    studentId: "s1",
    status: ATTEMPT_STATUS.RUNNING,
    startedAt: NOW,
    expiresAt: new Date(NOW.getTime() + TEN_MINUTES_MS),
    questionOrder: ["q1", "q2"],
    ...overrides,
  };
}

describe("quiz attempt service", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.findQuizById.mockResolvedValue(buildQuiz());
    mocks.findStudentProfileById.mockResolvedValue({ name: "Budi", studentClass: "10-1" });
    mocks.findResult.mockResolvedValue(null);
    mocks.findAttempt.mockResolvedValue(null);
    mocks.closeAttempt.mockResolvedValue(true);
    mocks.createResult.mockResolvedValue(undefined);
    mocks.incrementTotalExp.mockResolvedValue(undefined);
    mocks.hasPresentSession.mockResolvedValue(false);
    mocks.createAttempt.mockImplementation(async (input: Record<string, unknown>) => ({
      status: "created",
      attempt: { id: "att-1", status: ATTEMPT_STATUS.RUNNING, ...input },
    }));
  });

  describe("startQuizAttempt", () => {
    it("reports a missing quiz or student without creating an attempt", async () => {
      mocks.findQuizById.mockResolvedValueOnce(null);
      expect(await startQuizAttempt(STUDENT, "quiz-1", NOW)).toEqual({ status: "not_found" });

      mocks.findQuizById.mockResolvedValueOnce(buildQuiz({ questions: [] }));
      expect(await startQuizAttempt(STUDENT, "quiz-1", NOW)).toEqual({ status: "no_questions" });
      expect(mocks.createAttempt).not.toHaveBeenCalled();
    });

    it("refuses a student that already has a result", async () => {
      mocks.findResult.mockResolvedValue({ id: "res-1" });

      expect(await startQuizAttempt(STUDENT, "quiz-1", NOW)).toEqual({ status: "already_submitted" });
      expect(mocks.createAttempt).not.toHaveBeenCalled();
    });

    it("starts the clock on the server and serves the questions without keys or explanations", async () => {
      const outcome = await startQuizAttempt(STUDENT, "quiz-1", NOW);

      expect(mocks.createAttempt).toHaveBeenCalledWith({
        quizId: "quiz-1",
        studentId: "s1",
        branchCode: BRANCH,
        scheduleId: null,
        startedAt: NOW,
        expiresAt: new Date(NOW.getTime() + TEN_MINUTES_MS),
        questionOrder: ["q1", "q2"],
      });
      expect(outcome.status).toBe("started");
      if (outcome.status !== "started") return;

      expect(outcome.quiz.remainingSeconds).toBe(600);
      expect(outcome.quiz.questions.map(({ id }) => id)).toEqual(["q1", "q2"]);

      const serialized = JSON.stringify(outcome);
      expect(serialized).not.toContain("correctAnswers");
      expect(serialized).not.toContain("kunci pembahasan");
    });

    it("continues a running attempt with the remaining time, without creating another", async () => {
      mocks.findAttempt.mockResolvedValue(buildAttempt());

      const outcome = await startQuizAttempt(STUDENT, "quiz-1", minutesAfter(NOW, 5));

      expect(outcome.status === "started" && outcome.quiz.remainingSeconds).toBe(300);
      expect(mocks.createAttempt).not.toHaveBeenCalled();
    });

    it("closes an expired attempt as a timeout (score 0, no experience)", async () => {
      mocks.findAttempt.mockResolvedValue(buildAttempt());

      const outcome = await startQuizAttempt(STUDENT, "quiz-1", minutesAfter(NOW, 11));

      expect(outcome).toEqual({ status: "time_over" });
      expect(mocks.closeAttempt).toHaveBeenCalledWith(
        expect.objectContaining({ attemptId: "att-1", status: ATTEMPT_STATUS.EXPIRED, session: mocks.fakeSession }),
      );
      expect(mocks.createResult).toHaveBeenCalledWith(
        expect.objectContaining({ status: QUIZ_STATUS.TIMEOUT, score: 0, totalExpEarned: 0, questionCount: 2 }),
        mocks.fakeSession,
      );
      expect(mocks.incrementTotalExp).not.toHaveBeenCalled();
    });

    it("uses the attempt of the winner when two requests start at the same time", async () => {
      mocks.findAttempt
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(buildAttempt({ questionOrder: ["q2", "q1"] }));
      mocks.createAttempt.mockResolvedValue({ status: "duplicate" });

      const outcome = await startQuizAttempt(STUDENT, "quiz-1", NOW);

      expect(outcome.status === "started" && outcome.quiz.questions.map(({ id }) => id)).toEqual(["q2", "q1"]);
    });

    it("requires attendance for a class quiz, and uses the schedule's branch", async () => {
      mocks.findQuizById.mockResolvedValue(
        buildQuiz({ category: QUIZ_CATEGORY.CLASS, scheduleId: "sch-1", targetType: null, target: null, branchCode: BRANCH_ID.CENTER }),
      );
      mocks.findScheduleForAttendance.mockResolvedValue({
        id: "sch-1",
        branchCode: BRANCH,
        teacherId: "t1",
        date: new Date("2026-10-05T00:00:00.000Z"),
        targetClass: "10-1",
        subjectName: "Matematika",
        startTime: "14:30",
        endTime: "16:00",
      });

      expect(await startQuizAttempt(STUDENT, "quiz-1", NOW)).toEqual({ status: "denied", reason: "no_attendance" });
      expect(mocks.createAttempt).not.toHaveBeenCalled();

      mocks.hasPresentSession.mockResolvedValue(true);
      expect((await startQuizAttempt(STUDENT, "quiz-1", NOW)).status).toBe("started");
      expect(mocks.hasPresentSession).toHaveBeenLastCalledWith("s1", "sch-1");
    });
  });

  describe("submitQuizAttempt", () => {
    const SERVED_BACKWARDS = ["q2", "q1"];

    it("rejects a submission without a running attempt", async () => {
      expect(await submitQuizAttempt(STUDENT, "quiz-1", [["A"]], NOW)).toEqual({ status: "no_attempt" });

      mocks.findAttempt.mockResolvedValue(buildAttempt({ status: ATTEMPT_STATUS.SUBMITTED }));
      expect(await submitQuizAttempt(STUDENT, "quiz-1", [["A"]], NOW)).toEqual({ status: "already_submitted" });
      expect(mocks.createResult).not.toHaveBeenCalled();
    });

    it("grades by the served order, stores the verdicts, and pays the experience exactly once", async () => {
      mocks.findAttempt.mockResolvedValue(buildAttempt({ questionOrder: SERVED_BACKWARDS }));

      const outcome = await submitQuizAttempt(STUDENT, "quiz-1", [["B"], ["A"]], minutesAfter(NOW, 3));

      expect(outcome).toEqual({ status: "submitted", score: 100, exp: 40 });
      expect(mocks.closeAttempt).toHaveBeenCalledWith(
        expect.objectContaining({
          attemptId: "att-1",
          studentId: "s1",
          status: ATTEMPT_STATUS.SUBMITTED,
          session: mocks.fakeSession,
        }),
      );
      expect(mocks.createResult).toHaveBeenCalledWith(
        expect.objectContaining({
          status: QUIZ_STATUS.COMPLETED,
          branchCode: BRANCH,
          scheduleId: null,
          score: 100,
          totalExpEarned: 40,
          questionCount: 2,
          answers: [
            { questionId: "q2", studentAnswers: ["B"], isCorrect: true },
            { questionId: "q1", studentAnswers: ["A"], isCorrect: true },
          ],
        }),
        mocks.fakeSession,
      );
      expect(mocks.incrementTotalExp).toHaveBeenCalledTimes(1);
      expect(mocks.incrementTotalExp).toHaveBeenCalledWith("s1", 40, mocks.fakeSession);
    });

    it("cannot raise the score by sending only the answers that are right", async () => {
      mocks.findAttempt.mockResolvedValue(buildAttempt({ questionOrder: SERVED_BACKWARDS }));

      expect(await submitQuizAttempt(STUDENT, "quiz-1", [["B"]], NOW)).toEqual({
        status: "submitted",
        score: 50,
        exp: 20,
      });
    });

    it("grants no experience, and makes no experience write, for a score of zero", async () => {
      mocks.findAttempt.mockResolvedValue(buildAttempt({ questionOrder: SERVED_BACKWARDS }));

      expect(await submitQuizAttempt(STUDENT, "quiz-1", [["A"], ["B"]], NOW)).toEqual({
        status: "submitted",
        score: 0,
        exp: 0,
      });
      expect(mocks.incrementTotalExp).not.toHaveBeenCalled();
    });

    it("accepts a late submission inside the grace period, but not after it", async () => {
      mocks.findAttempt.mockResolvedValue(buildAttempt());
      const deadline = NOW.getTime() + TEN_MINUTES_MS;

      expect((await submitQuizAttempt(STUDENT, "quiz-1", [["A"], ["B"]], new Date(deadline + 20_000))).status).toBe("submitted");

      vi.clearAllMocks();
      mocks.findAttempt.mockResolvedValue(buildAttempt());
      mocks.findQuizById.mockResolvedValue(buildQuiz());
      mocks.findStudentProfileById.mockResolvedValue({ name: "Budi", studentClass: "10-1" });
      mocks.closeAttempt.mockResolvedValue(true);

      expect(await submitQuizAttempt(STUDENT, "quiz-1", [["A"], ["B"]], new Date(deadline + 31_000))).toEqual({
        status: "timed_out",
      });
      expect(mocks.createResult).toHaveBeenCalledWith(
        expect.objectContaining({ status: QUIZ_STATUS.TIMEOUT, score: 0, totalExpEarned: 0 }),
        mocks.fakeSession,
      );
      expect(mocks.incrementTotalExp).not.toHaveBeenCalled();
    });

    it("gives nothing to a request that lost the race to close the attempt", async () => {
      mocks.findAttempt.mockResolvedValue(buildAttempt());
      mocks.closeAttempt.mockResolvedValue(false);

      expect(await submitQuizAttempt(STUDENT, "quiz-1", [["A"], ["B"]], NOW)).toEqual({ status: "already_submitted" });
      expect(mocks.createResult).not.toHaveBeenCalled();
      expect(mocks.incrementTotalExp).not.toHaveBeenCalled();
    });

    it("treats a duplicate result as already submitted", async () => {
      mocks.findAttempt.mockResolvedValue(buildAttempt());
      mocks.createResult.mockRejectedValue(Object.assign(new Error("duplicate key"), { code: 11000 }));

      expect(await submitQuizAttempt(STUDENT, "quiz-1", [["A"], ["B"]], NOW)).toEqual({ status: "already_submitted" });
    });
  });
});