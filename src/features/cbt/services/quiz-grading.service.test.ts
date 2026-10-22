import { describe, expect, it } from "vitest";

import { QUESTION_TYPE } from "@/features/cbt/constants/cbt.const";
import {
  gradeQuiz,
  isAnswerCorrect,
  type GradableQuestion,
} from "@/features/cbt/services/quiz-grading.service";

function buildQuestion(overrides: Partial<GradableQuestion> = {}): GradableQuestion {
  return {
    id: "q1",
    questionType: QUESTION_TYPE.MULTIPLE_CHOICE,
    expWeight: 20,
    correctAnswers: ["B"],
    ...overrides,
  };
}

describe("isAnswerCorrect", () => {
  it.each([
    [["B"], true],
    [[" b "], true],
    [["A"], false],
    [[], false],
    [[""], false],
    [["B", "A"], false],
  ])("single choice with %j → %s", (answers, expected) => {
    expect(isAnswerCorrect(buildQuestion(), answers)).toBe(expected);
  });

  it("never accepts anything for a question without a usable key", () => {
    expect(isAnswerCorrect(buildQuestion({ correctAnswers: [] }), ["undefined"])).toBe(false);
    expect(isAnswerCorrect(buildQuestion({ correctAnswers: [""] }), [""])).toBe(false);
  });

  it("grades true/false like single choice", () => {
    const question = buildQuestion({ questionType: QUESTION_TYPE.TRUE_FALSE, correctAnswers: ["Benar"] });

    expect(isAnswerCorrect(question, ["benar"])).toBe(true);
    expect(isAnswerCorrect(question, ["Salah"])).toBe(false);
  });

  it("grades complex multiple choice as a set, in any order", () => {
    const question = buildQuestion({
      questionType: QUESTION_TYPE.COMPLEX_MULTIPLE_CHOICE,
      correctAnswers: ["A", "C"],
    });

    expect(isAnswerCorrect(question, ["c", "a"])).toBe(true);
    expect(isAnswerCorrect(question, ["A"])).toBe(false);
    expect(isAnswerCorrect(question, ["A", "B", "C"])).toBe(false);
  });

  it("accepts an short answer answer equal to any listed key", () => {
    const question = buildQuestion({
      questionType: QUESTION_TYPE.SHORT_ANSWER,
      correctAnswers: ["Jakarta", "DKI Jakarta"],
    });

    expect(isAnswerCorrect(question, [" dki jakarta "])).toBe(true);
    expect(isAnswerCorrect(question, ["Bandung"])).toBe(false);
  });
});

describe("gradeQuiz", () => {
  const FOUR_QUESTIONS = ["q1", "q2", "q3", "q4"].map((id) => buildQuestion({ id }));

  it("grades every question: a partial submission cannot raise the score", () => {
    expect(gradeQuiz(FOUR_QUESTIONS, [["B"]])).toMatchObject({
      correctCount: 1,
      incorrectCount: 3,
      earnedExp: 20,
      maxExp: 80,
      score: 25,
    });
  });

  it("gives full marks and the full experience for a perfect submission", () => {
    expect(gradeQuiz(FOUR_QUESTIONS, FOUR_QUESTIONS.map(() => ["B"]))).toMatchObject({
      score: 100,
      earnedExp: 80,
      incorrectCount: 0,
    });
  });

  it("keeps verdicts in question order and records missing answers as empty", () => {
    expect(gradeQuiz(FOUR_QUESTIONS.slice(0, 2), [["B"]]).verdicts).toEqual([
      { questionId: "q1", studentAnswers: ["B"], isCorrect: true },
      { questionId: "q2", studentAnswers: [], isCorrect: false },
    ]);
  });

  it("respects a weight of zero instead of replacing it with the default", () => {
    const questions = [buildQuestion({ id: "q1", expWeight: 0 }), buildQuestion({ id: "q2", expWeight: 20 })];

    expect(gradeQuiz(questions, [["B"]])).toMatchObject({ earnedExp: 0, maxExp: 20, score: 0 });
  });

  it("scores by the number of correct answers when every weight is zero", () => {
    const questions = [buildQuestion({ id: "q1", expWeight: 0 }), buildQuestion({ id: "q2", expWeight: 0 })];

    expect(gradeQuiz(questions, [["B"], ["A"]])).toMatchObject({ score: 50, earnedExp: 0 });
  });

  it("falls back to the default weight for an unusable weight", () => {
    expect(gradeQuiz([buildQuestion({ expWeight: Number.NaN })], [["B"]])).toMatchObject({
      earnedExp: 20,
      maxExp: 20,
    });
  });

  it("returns zero for a quiz without questions", () => {
    expect(gradeQuiz([], [])).toMatchObject({ score: 0, earnedExp: 0, correctCount: 0, incorrectCount: 0 });
  });
});