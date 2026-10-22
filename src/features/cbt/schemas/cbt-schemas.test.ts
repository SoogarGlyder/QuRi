import { describe, expect, it, vi } from "vitest";

import {
  questionBankPayloadSchema,
  questionInputSchema,
} from "@/features/cbt/schemas/question-bank.schema";
import {
  applyClassQuizSchema,
  distributeQuizSchema,
} from "@/features/cbt/schemas/quiz-assignment.schema";
import { submittedAnswersSchema } from "@/features/cbt/schemas/quiz-attempt.schema";

vi.mock("@/core/lib/official-photo-url", () => ({
  isOfficialPhotoUrl: (value: string) => value.startsWith("https://res.cloudinary.com/mycloud/"),
}));

const id = (value: number): string => value.toString(16).padStart(24, "0");

function question(overrides: Record<string, unknown> = {}) {
  return {
    questionType: "PG",
    questionText: "2 + 2 = ?",
    options: [
      { label: "A", text: "3" },
      { label: "B", text: "4" },
    ],
    correctAnswers: ["B"],
    expWeight: 20,
    ...overrides,
  };
}

function bank(overrides: Record<string, unknown> = {}) {
  return { title: "Bank A", subjectName: "Matematika", questions: [question()], ...overrides };
}

describe("questionInputSchema", () => {
  it("accepts a valid question and fills the optional fields", () => {
    expect(questionInputSchema.parse(question())).toMatchObject({ imageUrl: null, explanation: null, expWeight: 20 });
  });

  it("accepts a key written as the option label (any case) or as the option text", () => {
    expect(questionInputSchema.safeParse(question({ correctAnswers: ["b"] })).success).toBe(true);
    expect(questionInputSchema.safeParse(question({ correctAnswers: ["4"] })).success).toBe(true);
  });

  it("accepts numeric strings from forms and defaults the weight", () => {
    expect(questionInputSchema.parse(question({ expWeight: "30" })).expWeight).toBe(30);
    expect(questionInputSchema.parse({ ...question(), expWeight: undefined }).expWeight).toBe(20);
  });

  it("drops the options of an essay question, which needs only a key", () => {
    const parsed = questionInputSchema.parse(question({ questionType: "SHORT_ANSWER", correctAnswers: ["Jakarta"] }));

    expect(parsed.options).toEqual([]);
  });

  it("allows several keys only for complex multiple choice", () => {
    expect(questionInputSchema.safeParse(question({ questionType: "PGK", correctAnswers: ["A", "B"] })).success).toBe(true);
    expect(questionInputSchema.safeParse(question({ correctAnswers: ["A", "B"] })).success).toBe(false);
  });

  it.each([
    ["a key that matches no option", { correctAnswers: ["Z"] }],
    ["no key at all", { correctAnswers: [] }],
    ["a blank key", { correctAnswers: ["  "] }],
    ["fewer than two options", { options: [{ label: "A", text: "3" }], correctAnswers: ["A"] }],
    ["duplicate option labels", { options: [{ label: "A", text: "3" }, { label: "a", text: "4" }], correctAnswers: ["A"] }],
    ["a weight above the cap", { expWeight: 101 }],
    ["a negative weight", { expWeight: -1 }],
    ["an image from another host", { imageUrl: "https://evil.example.com/a.png" }],
    ["an unknown question type", { questionType: "XYZ" }],
    ["an empty question text", { questionText: "   " }],
  ])("rejects %s", (_label, overrides) => {
    expect(questionInputSchema.safeParse(question(overrides)).success).toBe(false);
  });

  it("accepts an image from the official cloud", () => {
    expect(
      questionInputSchema.safeParse(question({ imageUrl: "https://res.cloudinary.com/mycloud/image/upload/a.png" })).success,
    ).toBe(true);
  });
});

describe("questionBankPayloadSchema", () => {
  it("accepts a valid bank and keeps the flag for official banks", () => {
    expect(questionBankPayloadSchema.parse(bank({ isOfficial: true })).isOfficial).toBe(true);
  });

  it.each([
    ["a subject outside the options", { subjectName: "Umum" }],
    ["a zero duration", { durationMinutes: 0 }],
    ["a duration above the cap", { durationMinutes: 181 }],
    ["more questions than the cap", { questions: Array.from({ length: 201 }, () => question()) }],
    ["an empty title", { title: "  " }],
  ])("rejects %s", (_label, overrides) => {
    expect(questionBankPayloadSchema.safeParse(bank(overrides)).success).toBe(false);
  });

  it("accepts the duration as a numeric string", () => {
    expect(questionBankPayloadSchema.parse(bank({ durationMinutes: "15" })).durationMinutes).toBe(15);
  });
});

describe("assignment schemas", () => {
  it("treats a zero or blank duration override as 'use the bank's duration'", () => {
    expect(applyClassQuizSchema.parse({ bankId: id(1), scheduleId: id(2), durationOverwrite: 0 }).durationOverwrite).toBeUndefined();
    expect(applyClassQuizSchema.parse({ bankId: id(1), scheduleId: id(2), durationOverwrite: "" }).durationOverwrite).toBeUndefined();
    expect(applyClassQuizSchema.parse({ bankId: id(1), scheduleId: id(2), durationOverwrite: 45 }).durationOverwrite).toBe(45);
  });

  it("accepts a class target only for a known class", () => {
    expect(distributeQuizSchema.safeParse({ bankId: id(1), targetType: "CLASS", target: "10-1" }).success).toBe(true);
    expect(distributeQuizSchema.safeParse({ bankId: id(1), targetType: "CLASS", target: "13-1" }).success).toBe(false);
  });

  it("removes duplicate students and caps the list", () => {
    const parsed = distributeQuizSchema.parse({ bankId: id(1), targetType: "SPECIFIC_STUDENTS", target: [id(5), id(5), id(6)] });
    expect(parsed.target).toEqual([id(5), id(6)]);

    const tooMany = Array.from({ length: 201 }, (_, index) => id(index + 1));
    expect(distributeQuizSchema.safeParse({ bankId: id(1), targetType: "SPECIFIC_STUDENTS", target: tooMany }).success).toBe(false);
  });

  it.each([
    ["an unknown target type", { targetType: "EVERYONE", target: "x" }],
    ["a student list with a bad id", { targetType: "SPECIFIC_STUDENTS", target: ["123"] }],
    ["an empty student list", { targetType: "SPECIFIC_STUDENTS", target: [] }],
  ])("rejects %s", (_label, overrides) => {
    expect(distributeQuizSchema.safeParse({ bankId: id(1), ...overrides }).success).toBe(false);
  });
});

describe("submittedAnswersSchema", () => {
  it("normalizes text, lists, and nulls into one list per question", () => {
    expect(submittedAnswersSchema.parse(["a", ["a", "b"], null])).toEqual([["a"], ["a", "b"], []]);
  });

  it.each([
    ["a number", [5]],
    ["a very long answer", ["x".repeat(5_001)]],
    ["too many answers per question", [Array.from({ length: 11 }, () => "a")]],
    ["too many questions", Array.from({ length: 201 }, () => "a")],
  ])("rejects %s", (_label, answers) => {
    expect(submittedAnswersSchema.safeParse(answers).success).toBe(false);
  });
});