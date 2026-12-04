import { describe, expect, it, vi } from "vitest";

import {
  describeFirstIssue,
  getVisibleText,
  questionBankPayloadSchema,
  questionInputSchema,
} from "@/features/cbt/schemas/question-bank.schema";

vi.mock("@/core/lib/official-photo-url", () => ({
  isOfficialPhotoUrl: (value: string) => value.startsWith("https://res.cloudinary.com/mycloud/"),
}));

const options = (count: number) => ["satu", "dua", "tiga", "empat", "lima", "enam"].slice(0, count).map((text) => ({ text }));

function question(overrides: Record<string, unknown> = {}) {
  return {
    questionType: "PG",
    questionText: "<p>2 + 2 = ?</p>",
    options: options(4),
    correctAnswers: ["D"],
    expWeight: 20,
    ...overrides,
  };
}

function firstMessage(input: unknown): string | undefined {
  const result = questionInputSchema.safeParse(input);

  return result.success ? undefined : result.error.issues[0]?.message;
}

describe("multiple choice", () => {
  it("assigns the labels by position and ignores the labels sent by the client", () => {
    const parsed = questionInputSchema.parse(
      question({ options: options(4).map((option, index) => ({ ...option, label: `X${index}` })) }),
    );

    expect(parsed.options.map(({ label }) => label)).toEqual(["A", "B", "C", "D"]);
  });

  it.each([2, 3, 6])("rejects %s options", (count) => {
    expect(firstMessage(question({ options: options(count) }))).toBe("jumlah opsi harus 4 atau 5.");
  });

  it("accepts five options and a key on the fifth", () => {
    expect(questionInputSchema.safeParse(question({ options: options(5), correctAnswers: ["E"] })).success).toBe(true);
  });

  it.each([
    ["a label beyond the options", ["E"]],
    ["a lowercase label", ["d"]],
    ["the text of an option", ["empat"]],
    ["no key", []],
  ])("rejects %s as key", (_label, correctAnswers) => {
    expect(firstMessage(question({ correctAnswers }))).toBe("kunci jawaban harus salah satu opsi yang ada.");
  });

  it("allows only one key for a single choice, but several (unique and sorted) for a complex one", () => {
    expect(firstMessage(question({ correctAnswers: ["A", "B"] }))).toBe("pilihan ganda hanya boleh punya 1 kunci.");

    const complex = questionInputSchema.parse(question({ questionType: "PG_KOMPLEKS", correctAnswers: ["C", "A", "C"] }));
    expect(complex.correctAnswers).toEqual(["A", "C"]);
  });

  it("names the empty option", () => {
    const blank = [...options(4).slice(0, 2), { text: "  " }, ...options(4).slice(3)];

    expect(firstMessage(question({ options: blank }))).toBe("opsi C wajib diisi.");
  });
});

describe("true/false and short answer", () => {
  it("forces the true/false options and ignores the ones sent", () => {
    const parsed = questionInputSchema.parse(question({ questionType: "BENAR_SALAH", options: options(4), correctAnswers: ["B"] }));

    expect(parsed.options).toEqual([{ label: "A", text: "Benar" }, { label: "B", text: "Salah" }]);
    expect(firstMessage(question({ questionType: "BENAR_SALAH", correctAnswers: ["C"] }))).toBe("pilih Benar atau Salah sebagai kunci.");
  });

  it("needs exactly one key for a short answer, and drops the options", () => {
    expect(questionInputSchema.parse(question({ questionType: "ISIAN", correctAnswers: ["Jakarta"] })).options).toEqual([]);
    expect(firstMessage(question({ questionType: "ISIAN", correctAnswers: [] }))).toBe("kunci isian wajib diisi.");
    expect(firstMessage(question({ questionType: "ISIAN", correctAnswers: ["a", "b"] }))).toBe("kunci isian wajib diisi.");
  });
});

describe("question text, image, weight, and type", () => {
  it("needs visible text or an image", () => {
    expect(getVisibleText("<p> </p>")).toBe("");
    expect(firstMessage(question({ questionText: "<p></p>" }))).toBe("pertanyaan wajib diisi.");
    expect(
      questionInputSchema.safeParse(question({ questionText: "<p></p>", imageUrl: "https://res.cloudinary.com/mycloud/a.png" })).success,
    ).toBe(true);
  });

  it("only accepts images from the official storage", () => {
    expect(questionInputSchema.safeParse(question({ imageUrl: "https://evil.example.com/a.png" })).success).toBe(false);
    expect(questionInputSchema.safeParse(question({ imageUrl: "http://res.cloudinary.com/mycloud/a.png" })).success).toBe(false);
  });

  it.each([[0, true], ["30", true], [1000, true], [1001, false], [-1, false], [1.5, false]])(
    "weight %j → %s",
    (expWeight, valid) => {
      expect(questionInputSchema.safeParse(question({ expWeight })).success).toBe(valid);
    },
  );

  it("rejects an unknown type, and the legacy type names", () => {
    ["XYZ", "ESSAY", "BS", "PGK"].forEach((questionType) => {
      expect(questionInputSchema.safeParse(question({ questionType })).success).toBe(false);
    });
  });

  it("rejects too long question text and explanation", () => {
    expect(firstMessage(question({ questionText: "x".repeat(20_001) }))).toBe("pertanyaan terlalu panjang.");
    expect(firstMessage(question({ explanation: "x".repeat(20_001) }))).toBe("pembahasan terlalu panjang.");
  });
});

describe("question bank payload", () => {
  const bank = (overrides: Record<string, unknown> = {}) => ({
    title: "Bank A", subjectName: "Matematika", questions: [question()], ...overrides,
  });

  it.each([
    ["an empty title", { title: "  " }, "Judul Master Soal wajib diisi."],
    ["a title that is too long", { title: "x".repeat(256) }, "Judul terlalu panjang."],
    ["a subject outside the options", { subjectName: "Umum" }, "Mata pelajaran tidak valid."],
    ["a zero duration", { durationMinutes: 0 }, "Durasi harus 1-180 menit."],
    ["a duration above the cap", { durationMinutes: 181 }, "Durasi harus 1-180 menit."],
    ["no questions", { questions: [] }, "Minimal harus ada 1 soal."],
    ["too many questions", { questions: Array.from({ length: 201 }, () => question()) }, "Maksimal 200 soal per paket."],
  ])("rejects %s", (_label, overrides, message) => {
    const result = questionBankPayloadSchema.safeParse(bank(overrides));

    expect(result.success ? undefined : describeFirstIssue(result.error)).toBe(message);
  });

  it("accepts the duration as a numeric string", () => {
    expect(questionBankPayloadSchema.parse(bank({ durationMinutes: "15" })).durationMinutes).toBe(15);
  });

  it("prefixes an error inside a question with the question number", () => {
    const result = questionBankPayloadSchema.safeParse(bank({ questions: [question(), question({ options: options(3) })] }));

    expect(result.success ? undefined : describeFirstIssue(result.error)).toBe("Soal #2: jumlah opsi harus 4 atau 5.");
  });
});