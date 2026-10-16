import "server-only";
import mongoose from "mongoose";
import { z } from "zod";

import { isDuplicateKeyError } from "@/core/errors/error.util";
import { connectToDatabase } from "@/core/infrastructure/database/mongodb";
import { createLogger } from "@/core/observability/logger";
import {
  QUIZ_CATEGORY,
  QUIZ_TARGET_TYPE,
  type QuizCategory,
  type QuizTargetType,
} from "@/features/cbt/constants/cbt.const";
import Quiz from "@/features/cbt/models/quiz.model";
import {
  toQuestionWrite,
  toStoredQuestion,
  type QuestionDocument,
} from "@/features/cbt/repositories/question-mapper";
import type { QuizSubject, StoredQuestion } from "@/features/cbt/types/cbt.type";
import { isValidObjectId } from "@/shared/utils/validation.util";

const logger = createLogger("quiz.repository");

export interface QuizSummary extends QuizSubject {
  readonly id: string;
  readonly title: string;
  readonly durationMinutes: number;
  readonly questionCount: number;
}

export interface StoredQuiz extends QuizSubject {
  readonly id: string;
  readonly title: string;
  readonly creatorId: string;
  readonly creatorName: string;
  readonly sourceBankId: string | null;
  readonly randomizeQuestions: boolean;
  readonly randomizeOptions: boolean;
  readonly durationMinutes: number;
  readonly questions: readonly StoredQuestion[];
}

export interface ClassQuizInput {
  readonly scheduleId: string;
  readonly branchCode: string;
  readonly title: string;
  readonly sourceBankId: string;
  readonly creatorId: string;
  readonly creatorName: string;
  readonly durationMinutes: number;
  readonly questions: readonly StoredQuestion[];
}

export interface IndependentQuizInput {
  readonly targetType: QuizTargetType;
  readonly target: string | readonly string[];
  readonly branchCode: string;
  readonly title: string;
  readonly sourceBankId: string;
  readonly creatorId: string;
  readonly creatorName: string;
  readonly durationMinutes: number;
  readonly questions: readonly StoredQuestion[];
}

interface QuizDocument {
  readonly _id: mongoose.Types.ObjectId;
  readonly quizCategory: QuizCategory;
  readonly scheduleId?: mongoose.Types.ObjectId | null;
  readonly targetType?: QuizTargetType | null;
  readonly target?: unknown;
  readonly title: string;
  readonly sourceBankId?: mongoose.Types.ObjectId | null;
  readonly branchCode: string;
  readonly creatorId?: mongoose.Types.ObjectId | null;
  readonly creatorName: string;
  readonly isActive: boolean;
  readonly randomizeQuestions?: boolean;
  readonly randomizeOptions?: boolean;
  readonly durationMinutes: number;
  readonly questions?: readonly QuestionDocument[];
  
}

const objectIdSchema = z.instanceof(mongoose.Types.ObjectId);

const summaryRowSchema = z.object({
  _id: objectIdSchema,
  quizCategory: z.enum([QUIZ_CATEGORY.CLASS, QUIZ_CATEGORY.INDEPENDENT]),
  scheduleId: objectIdSchema.nullish(),
  targetType: z.enum([QUIZ_TARGET_TYPE.CLASS, QUIZ_TARGET_TYPE.SPECIFIC_STUDENTS]).nullish(),
  target: z.unknown(),
  title: z.string(),
  branchCode: z.string(),
  isActive: z.boolean(),
  durationMinutes: z.number(),
  questionCount: z.number().int(),
});

async function findSummaries(match: Record<string, unknown>): Promise<readonly QuizSummary[]> {
  await connectToDatabase();

  const rows = await Quiz.aggregate<unknown>([
    { $match: match },
    {
      $project: {
        quizCategory: 1,
        scheduleId: 1,
        targetType: 1,
        target: 1,
        title: 1,
        branchCode: 1,
        isActive: 1,
        durationMinutes: 1,
        questionCount: { $size: { $ifNull: ["$questions", []] } },
      },
    },
  ]);

  return rows.flatMap((row) => {
    const parsedRow = summaryRowSchema.safeParse(row);

    if (!parsedRow.success) {
      logger.error("A quiz row is invalid and was skipped.", {
        invalidFields: parsedRow.error.issues.map((issue) => issue.path.map(String).join(".")),
      });
      return [];
    }

    const data = parsedRow.data;
    return [
      {
        id: data._id.toString(),
        category: data.quizCategory,
        scheduleId: data.scheduleId?.toString() ?? null,
        targetType: data.targetType ?? null,
        target: data.target,
        title: data.title,
        branchCode: data.branchCode,
        isActive: data.isActive,
        durationMinutes: data.durationMinutes,
        questionCount: data.questionCount,
      },
    ];
  });
}

export async function findQuizSummaryById(quizId: string): Promise<QuizSummary | null> {
  if (!isValidObjectId(quizId)) return null;

  const [summary] = await findSummaries({ _id: new mongoose.Types.ObjectId(quizId) });

  return summary ?? null;
}

export async function findClassQuizSummaryBySchedule(scheduleId: string): Promise<QuizSummary | null> {
  if (!isValidObjectId(scheduleId)) return null;

  const [summary] = await findSummaries({
    scheduleId: new mongoose.Types.ObjectId(scheduleId),
    quizCategory: QUIZ_CATEGORY.CLASS,
  });

  return summary ?? null;
}

/** Memuat soal LENGKAP dengan kunci jawaban: hanya untuk dipakai di server, tidak pernah dikirim ke siswa. */
export async function findQuizById(quizId: string): Promise<StoredQuiz | null> {
  if (!isValidObjectId(quizId)) return null;

  await connectToDatabase();

  const quizDocument: QuizDocument | null = await Quiz.findById(quizId).lean();
  if (!quizDocument) return null;

  return {
    id: quizDocument._id.toString(),
    category: quizDocument.quizCategory,
    scheduleId: quizDocument.scheduleId?.toString() ?? null,
    targetType: quizDocument.targetType ?? null,
    target: quizDocument.target,
    title: quizDocument.title,
    creatorId: quizDocument.creatorId?.toString() ?? "",
    creatorName: quizDocument.creatorName,
    sourceBankId: quizDocument.sourceBankId?.toString() ?? null,
    branchCode: quizDocument.branchCode,
    isActive: quizDocument.isActive,
    randomizeQuestions: quizDocument.randomizeQuestions ?? false,
    randomizeOptions: quizDocument.randomizeOptions ?? false,
    durationMinutes: quizDocument.durationMinutes,
    questions: (quizDocument.questions ?? []).map(toStoredQuestion),
  };
}

/**
 * Pembaruan lebih dulu, pembuatan bila belum ada. Tanpa upsert: upsert membuang field immutable
 * (creatorId, branchCode). Indeks unik parsial {scheduleId} menjaga balapan: yang kalah memperbarui.
 */
export async function upsertClassQuiz(
  input: ClassQuizInput,
): Promise<{ readonly id: string; readonly isReplacement: boolean }> {
  await connectToDatabase();

  const questions = input.questions.map(toQuestionWrite);
  const filter = {
    scheduleId: new mongoose.Types.ObjectId(input.scheduleId),
    quizCategory: QUIZ_CATEGORY.CLASS,
  };

  const updateExisting = async (): Promise<string | null> => {
    const updatedQuiz = await Quiz.findOneAndUpdate(
      filter,
      {
        $set: {
          title: input.title,
          sourceBankId: new mongoose.Types.ObjectId(input.sourceBankId),
          durationMinutes: input.durationMinutes,
          questions,
          isActive: true,
        },
      },
      { returnDocument: "after", projection: { _id: 1 }, runValidators: true },
    ).lean();

    return updatedQuiz ? updatedQuiz._id.toString() : null;
  };

  const updatedId = await updateExisting();
  if (updatedId !== null) return { id: updatedId, isReplacement: true };

  try {
    const createdQuiz = await Quiz.create({
      quizCategory: QUIZ_CATEGORY.CLASS,
      scheduleId: filter.scheduleId,
      title: input.title,
      sourceBankId: new mongoose.Types.ObjectId(input.sourceBankId),
      branchCode: input.branchCode,
      creatorId: new mongoose.Types.ObjectId(input.creatorId),
      creatorName: input.creatorName,
      durationMinutes: input.durationMinutes,
      questions,
      isActive: true,
    });

    return { id: createdQuiz._id.toString(), isReplacement: false };
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;

    const raceWinnerId = await updateExisting();
    if (raceWinnerId === null) throw error;

    return { id: raceWinnerId, isReplacement: true };
  }
}

export async function createIndependentQuiz(
  input: IndependentQuizInput,
): Promise<{ readonly id: string }> {
  await connectToDatabase();

  const createdQuiz = await Quiz.create({
    quizCategory: QUIZ_CATEGORY.INDEPENDENT,
    targetType: input.targetType,
    target: input.target,
    title: input.title,
    sourceBankId: new mongoose.Types.ObjectId(input.sourceBankId),
    branchCode: input.branchCode,
    creatorId: new mongoose.Types.ObjectId(input.creatorId),
    creatorName: input.creatorName,
    durationMinutes: input.durationMinutes,
    questions: input.questions.map(toQuestionWrite),
    isActive: true,
  });

  return { id: createdQuiz._id.toString() };
}

export async function deleteClassQuiz(quizId: string): Promise<boolean> {
  await connectToDatabase();

  const result = await Quiz.deleteOne({ _id: quizId, quizCategory: QUIZ_CATEGORY.CLASS });

  return result.deletedCount > 0;
}