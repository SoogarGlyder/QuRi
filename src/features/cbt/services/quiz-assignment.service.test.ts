import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AuthContext } from "@/features/auth/services/guard.service";
import {
  applyClassQuizToSchedule,
  distributeQuizToTargets,
  removeClassQuizFromSchedule,
} from "@/features/cbt/services/quiz-assignment.service";
import { BRANCH_ID } from "@/features/users/constants/branch.const";
import { TEACHER_RANK, USER_ROLE } from "@/features/users/constants/users.const";

const mocks = vi.hoisted(() => ({
  findScheduleForAttendance: vi.fn(),
  findBankById: vi.fn(),
  countAttemptsOfQuiz: vi.fn(),
  countResultsOfQuiz: vi.fn(),
  findClassQuizSummaryBySchedule: vi.fn(),
  upsertClassQuiz: vi.fn(),
  createIndependentQuiz: vi.fn(),
  deleteClassQuiz: vi.fn(),
  findActiveStudentIdsInScope: vi.fn(),
  findUserNameById: vi.fn(),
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
  findActiveStudentIdsInScope: mocks.findActiveStudentIdsInScope,
  findUserNameById: mocks.findUserNameById,
}));
vi.mock("@/features/cbt/repositories/question-bank.repository", () => ({ findBankById: mocks.findBankById }));
vi.mock("@/features/cbt/repositories/quiz-attempt.repository", () => ({ countAttemptsOfQuiz: mocks.countAttemptsOfQuiz }));
vi.mock("@/features/cbt/repositories/quiz-result.repository", () => ({ countResultsOfQuiz: mocks.countResultsOfQuiz }));
vi.mock("@/features/cbt/repositories/quiz.repository", () => ({
  findClassQuizSummaryBySchedule: mocks.findClassQuizSummaryBySchedule,
  upsertClassQuiz: mocks.upsertClassQuiz,
  createIndependentQuiz: mocks.createIndependentQuiz,
  deleteClassQuiz: mocks.deleteClassQuiz,
}));

const BRANCH = BRANCH_ID.CPT;
const NOW = new Date("2026-10-05T03:00:00.000Z"); // 10:00 WIB

const OWNER: AuthContext = {
  userId: "teacher-1",
  role: USER_ROLE.TEACHER.id,
  rank: TEACHER_RANK.FULL_TIME,
  branchCode: BRANCH,
  assignedClasses: [],
};
const OTHER_TEACHER: AuthContext = { ...OWNER, userId: "teacher-2" };
const SUPER_ADMIN: AuthContext = {
  userId: "admin-1",
  role: USER_ROLE.ADMIN.id,
  rank: undefined,
  branchCode: BRANCH_ID.CENTER,
  assignedClasses: [],
};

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

const BANK = {
  id: "bank-1",
  branchCode: BRANCH,
  creatorId: "teacher-1",
  isOfficial: false,
  isActive: true,
  title: "Bank A",
  subjectName: "Matematika",
  creatorName: "Kak Sari",
  durationMinutes: 15,
  questions: [{ id: "q1" }],
};

const APPLY_INPUT = { bankId: "bank-1", scheduleId: "sch-1", durationOverwrite: undefined };

describe("quiz assignment service", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.findScheduleForAttendance.mockResolvedValue(SCHEDULE);
    mocks.findBankById.mockResolvedValue(BANK);
    mocks.findClassQuizSummaryBySchedule.mockResolvedValue(null);
    mocks.countAttemptsOfQuiz.mockResolvedValue(0);
    mocks.countResultsOfQuiz.mockResolvedValue(0);
    mocks.findUserNameById.mockResolvedValue("Sari");
    mocks.upsertClassQuiz.mockResolvedValue({ id: "quiz-1", isReplacement: false });
    mocks.createIndependentQuiz.mockResolvedValue({ id: "quiz-2" });
  });

  describe("applyClassQuizToSchedule", () => {
    it("rejects a missing schedule and a teacher who does not own it", async () => {
      mocks.findScheduleForAttendance.mockResolvedValueOnce(null);
      expect(await applyClassQuizToSchedule(OWNER, APPLY_INPUT, NOW)).toEqual({ status: "schedule_not_found" });

      expect(await applyClassQuizToSchedule(OTHER_TEACHER, APPLY_INPUT, NOW)).toEqual({ status: "schedule_denied" });
      expect(mocks.upsertClassQuiz).not.toHaveBeenCalled();
    });

    it("refuses a schedule that is already over", async () => {
      mocks.findScheduleForAttendance.mockResolvedValue({ ...SCHEDULE, date: new Date("2026-10-04T00:00:00.000Z") });

      expect(await applyClassQuizToSchedule(OWNER, APPLY_INPUT, NOW)).toEqual({ status: "schedule_past" });
    });

    it.each([
      ["a bank that does not exist", null, "bank_not_found"],
      ["a private bank of another teacher", { ...BANK, creatorId: "someone-else" }, "bank_denied"],
      ["a deleted bank", { ...BANK, isActive: false }, "bank_denied"],
      ["a bank without questions", { ...BANK, questions: [] }, "bank_empty"],
    ])("refuses %s", async (_label, bank, expected) => {
      mocks.findBankById.mockResolvedValue(bank);

      expect(await applyClassQuizToSchedule(OWNER, APPLY_INPUT, NOW)).toEqual({ status: expected });
      expect(mocks.upsertClassQuiz).not.toHaveBeenCalled();
    });

    it("accepts an official bank of the center", async () => {
      mocks.findBankById.mockResolvedValue({ ...BANK, creatorId: "pusat", branchCode: BRANCH_ID.CENTER, isOfficial: true });

      expect((await applyClassQuizToSchedule(OWNER, APPLY_INPUT, NOW)).status).toBe("applied");
    });

    it("locks the quiz once a student has started or finished it", async () => {
      mocks.findClassQuizSummaryBySchedule.mockResolvedValue({ id: "quiz-1" });
      mocks.countAttemptsOfQuiz.mockResolvedValue(1);

      expect(await applyClassQuizToSchedule(OWNER, APPLY_INPUT, NOW)).toEqual({ status: "already_started" });
      expect(mocks.upsertClassQuiz).not.toHaveBeenCalled();
    });

    it("stores the SCHEDULE's branch (not the actor's) and the creator's display name", async () => {
      const outcome = await applyClassQuizToSchedule(SUPER_ADMIN, APPLY_INPUT, NOW);

      expect(outcome).toEqual({ status: "applied", quizId: "quiz-1", isReplacement: false, branchCode: BRANCH });
      expect(mocks.upsertClassQuiz).toHaveBeenCalledWith(
        expect.objectContaining({
          scheduleId: "sch-1",
          branchCode: BRANCH,
          sourceBankId: "bank-1",
          creatorId: "admin-1",
          creatorName: "Admin Quantum",
          durationMinutes: 15,
          questions: BANK.questions,
        }),
      );
    });

    it("lets a duration override win over the bank's duration", async () => {
      await applyClassQuizToSchedule(OWNER, { ...APPLY_INPUT, durationOverwrite: 30 }, NOW);

      expect(mocks.upsertClassQuiz).toHaveBeenCalledWith(
        expect.objectContaining({ durationMinutes: 30, creatorName: "Kak Sari" }),
      );
    });
  });

  describe("distributeQuizToTargets", () => {
    const CLASS_INPUT = { bankId: "bank-1", targetType: "CLASS", target: "10-1", durationOverwrite: undefined } as const;
    const STUDENTS_INPUT = {
      bankId: "bank-1",
      targetType: "SPECIFIC_STUDENTS",
      target: ["s1", "s2", "s3"],
      durationOverwrite: undefined,
    } as const;

    it("applies the same bank rules as class quizzes", async () => {
      mocks.findBankById.mockResolvedValue({ ...BANK, creatorId: "someone-else" });

      expect(await distributeQuizToTargets(OWNER, CLASS_INPUT)).toEqual({ status: "bank_denied" });
      expect(mocks.createIndependentQuiz).not.toHaveBeenCalled();
    });

    it("sends a class quiz in the actor's branch without checking students", async () => {
      expect(await distributeQuizToTargets(OWNER, CLASS_INPUT)).toEqual({ status: "distributed", quizId: "quiz-2" });
      expect(mocks.createIndependentQuiz).toHaveBeenCalledWith(
        expect.objectContaining({ targetType: "CLASS", target: "10-1", branchCode: BRANCH, creatorName: "Kak Sari" }),
      );
      expect(mocks.findActiveStudentIdsInScope).not.toHaveBeenCalled();
    });

    it("refuses a student list with students that are not active students of the branch", async () => {
      mocks.findActiveStudentIdsInScope.mockResolvedValue(new Set(["s1"]));

      expect(await distributeQuizToTargets(OWNER, STUDENTS_INPUT)).toEqual({ status: "unknown_students", missingCount: 2 });
      expect(mocks.findActiveStudentIdsInScope).toHaveBeenCalledWith({
        ids: ["s1", "s2", "s3"],
        branchFilter: { branchCode: BRANCH },
      });
      expect(mocks.createIndependentQuiz).not.toHaveBeenCalled();
    });

    it("sends the quiz once every listed student is valid", async () => {
      mocks.findActiveStudentIdsInScope.mockResolvedValue(new Set(["s1", "s2", "s3"]));

      expect((await distributeQuizToTargets(OWNER, STUDENTS_INPUT)).status).toBe("distributed");
    });
  });

  describe("removeClassQuizFromSchedule", () => {
    it("reports a schedule without a quiz and a quiz that was started", async () => {
      expect(await removeClassQuizFromSchedule(OWNER, "sch-1")).toEqual({ status: "no_quiz" });

      mocks.findClassQuizSummaryBySchedule.mockResolvedValue({ id: "quiz-1" });
      mocks.countResultsOfQuiz.mockResolvedValue(2);
      expect(await removeClassQuizFromSchedule(OWNER, "sch-1")).toEqual({ status: "already_started" });
      expect(mocks.deleteClassQuiz).not.toHaveBeenCalled();
    });

    it("removes an untouched quiz, only for someone who may edit the schedule", async () => {
      mocks.findClassQuizSummaryBySchedule.mockResolvedValue({ id: "quiz-1" });

      expect(await removeClassQuizFromSchedule(OTHER_TEACHER, "sch-1")).toEqual({ status: "schedule_denied" });
      expect(await removeClassQuizFromSchedule(OWNER, "sch-1")).toEqual({ status: "removed" });
      expect(mocks.deleteClassQuiz).toHaveBeenCalledWith("quiz-1");
    });
  });
});