import { describe, expect, it } from "vitest";

import { QUIZ_CATEGORY, QUIZ_TARGET_TYPE } from "@/features/cbt/constants/cbt.const";
import {
  decideQuizStart,
  decideQuizVisibility,
  type ClassScheduleContext,
  type QuizAccessDenial,
  type QuizViewer,
} from "@/features/cbt/services/quiz-access-policy.service";
import type { QuizSubject } from "@/features/cbt/types/cbt.type";
import { BRANCH_ID } from "@/features/users/constants/branch.const";

const BRANCH = BRANCH_ID.CPT;
const VIEWER: QuizViewer = { userId: "s1", branchCode: BRANCH, studentClass: "10-1" };
const SCHEDULE: ClassScheduleContext = { targetClass: "10-1", dateKey: "2026-10-05", branchCode: BRANCH };

function classQuiz(overrides: Partial<QuizSubject> = {}): QuizSubject {
  return {
    category: QUIZ_CATEGORY.CLASS,
    isActive: true,
    branchCode: BRANCH,
    scheduleId: "sch-1",
    targetType: null,
    target: null,
    ...overrides,
  };
}

function independentQuiz(overrides: Partial<QuizSubject> = {}): QuizSubject {
  return {
    category: QUIZ_CATEGORY.INDEPENDENT,
    isActive: true,
    branchCode: BRANCH,
    scheduleId: null,
    targetType: QUIZ_TARGET_TYPE.CLASS,
    target: "10-1",
    ...overrides,
  };
}

type DenialRow = readonly [string, QuizSubject, ClassScheduleContext | null, QuizAccessDenial];

const CLASS_DENIALS: readonly DenialRow[] = [
  ["an inactive quiz", classQuiz({ isActive: false }), SCHEDULE, "quiz_inactive"],
  ["a missing schedule", classQuiz(), null, "schedule_missing"],
  ["a quiz without a schedule id", classQuiz({ scheduleId: null }), SCHEDULE, "schedule_missing"],
  ["a schedule of another branch", classQuiz(), { ...SCHEDULE, branchCode: BRANCH_ID.KBY }, "branch_mismatch"],
  ["a schedule of another class", classQuiz(), { ...SCHEDULE, targetClass: "10-2" }, "wrong_class"],
];

const INDEPENDENT_DENIALS: readonly DenialRow[] = [
  ["a class target of another class", independentQuiz({ target: "10-2" }), null, "wrong_class"],
  [
    "a student list without the viewer",
    independentQuiz({ targetType: QUIZ_TARGET_TYPE.SPECIFIC_STUDENTS, target: ["s9"] }),
    null,
    "not_a_recipient",
  ],
  ["a quiz without a target type", independentQuiz({ targetType: null }), null, "unknown_target"],
  ["a class target given as a list", independentQuiz({ target: ["10-1"] }), null, "unknown_target"],
  [
    "a student list with non-text entries",
    independentQuiz({ targetType: QUIZ_TARGET_TYPE.SPECIFIC_STUDENTS, target: [1, 2] }),
    null,
    "unknown_target",
  ],
  ["content of another branch", independentQuiz({ branchCode: BRANCH_ID.KBY }), null, "branch_mismatch"],
];

describe("decideQuizVisibility", () => {
  it("shows a class quiz to a student of the schedule's class and branch", () => {
    expect(decideQuizVisibility(classQuiz(), VIEWER, SCHEDULE)).toEqual({ ok: true });
  });

  it("trusts the schedule's branch, not the possibly stale copy on the quiz", () => {
    expect(decideQuizVisibility(classQuiz({ branchCode: BRANCH_ID.CENTER }), VIEWER, SCHEDULE)).toEqual({ ok: true });
  });

  it.each([...CLASS_DENIALS, ...INDEPENDENT_DENIALS])("denies %s", (_label, quiz, schedule, reason) => {
    expect(decideQuizVisibility(quiz, VIEWER, schedule)).toEqual({ ok: false, reason });
  });

  it.each([
    ["a class target that matches", independentQuiz()],
    ["a student list that includes the viewer", independentQuiz({ targetType: QUIZ_TARGET_TYPE.SPECIFIC_STUDENTS, target: ["s9", "s1"] })],
    ["central content, which every branch can see", independentQuiz({ branchCode: BRANCH_ID.CENTER })],
  ])("shows %s", (_label, quiz) => {
    expect(decideQuizVisibility(quiz, VIEWER, null)).toEqual({ ok: true });
  });
});

describe("decideQuizStart", () => {
  const PRESENT = { hasPresentSession: true, todayKey: "2026-10-05" };

  it("requires attendance for class quizzes", () => {
    expect(decideQuizStart(classQuiz(), VIEWER, SCHEDULE, { ...PRESENT, hasPresentSession: false })).toEqual({
      ok: false,
      reason: "no_attendance",
    });
  });

  it("lets a present student start on the day of the class", () => {
    expect(decideQuizStart(classQuiz(), VIEWER, SCHEDULE, PRESENT)).toEqual({ ok: true });
  });

  it("closes class quizzes after the day of the schedule", () => {
    expect(decideQuizStart(classQuiz(), VIEWER, SCHEDULE, { ...PRESENT, todayKey: "2026-10-06" })).toEqual({
      ok: false,
      reason: "schedule_ended",
    });
  });

  it("does not require attendance for independent quizzes", () => {
    expect(decideQuizStart(independentQuiz(), VIEWER, null, { hasPresentSession: false, todayKey: "2026-10-05" })).toEqual({
      ok: true,
    });
  });

  it("keeps every visibility denial", () => {
    expect(decideQuizStart(classQuiz({ isActive: false }), VIEWER, SCHEDULE, PRESENT)).toEqual({
      ok: false,
      reason: "quiz_inactive",
    });
  });
});