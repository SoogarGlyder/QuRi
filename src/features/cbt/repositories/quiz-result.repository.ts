import "server-only";
import mongoose, { type ClientSession } from "mongoose";
import { z } from "zod";

import { connectToDatabase } from "@/core/infrastructure/database/mongodb";
import { QUIZ_STATUS, type QuizStatus } from "@/features/cbt/constants/cbt.const";
import QuizResult from "@/features/cbt/models/quiz-result.model";
import { isValidObjectId } from "@/shared/utils/validation.util";

export interface StoredAnswer {
  readonly questionId: string;
  readonly studentAnswers: readonly string[];
  readonly isCorrect: boolean;
}

export interface StoredResult {
  readonly id: string;
  readonly quizId: string;
  readonly studentId: string;
  readonly status: QuizStatus;
  readonly score: number;
  readonly totalExpEarned: number;
  readonly questionCount: number;
  readonly answers: readonly StoredAnswer[];
}

export interface NewResult {
  readonly quizId: string;
  readonly studentId: string;
  readonly studentName: string;
  readonly branchCode: string;
  readonly scheduleId: string | null;
  readonly status: QuizStatus;
  readonly answers: readonly StoredAnswer[];
  readonly totalCorrect: number;
  readonly totalIncorrect: number;
  readonly score: number;
  readonly totalExpEarned: number;
  readonly questionCount: number;
  readonly startTime: Date;
  readonly endTime: Date;
  readonly durationSeconds: number;
}

export interface ResultScoreRow {
  readonly studentId: string;
  readonly score: number;
  readonly status: QuizStatus;
}

export interface HistoryRow {
  readonly id: string;
  readonly quizId: string;
  readonly scheduleId: string | null;
  readonly score: number;
  readonly createdAt: Date;
  readonly questionCount: number;
}

const objectIdSchema = z.instanceof(mongoose.Types.ObjectId);

const historyRowSchema = z.object({
  _id: objectIdSchema,
  quizId: objectIdSchema,
  scheduleId: objectIdSchema.nullish(),
  score: z.number().default(0),
  createdAt: z.date(),
  questionCount: z.number().default(0),
  answerCount: z.number().int(),
});

interface ResultDocument {
  readonly _id: mongoose.Types.ObjectId;
  readonly quizId: mongoose.Types.ObjectId;
  readonly studentId: mongoose.Types.ObjectId;
  readonly status: QuizStatus;
  readonly score: number;
  readonly totalExpEarned: number;
  readonly questionCount?: number;
  readonly answers?: readonly {
    readonly questionId: mongoose.Types.ObjectId;
    readonly studentAnswers?: readonly string[];
    readonly isCorrect?: boolean;
  }[];
}

function withSession(session: ClientSession | undefined) {
  return session === undefined ? {} : { session };
}

export async function findResult(quizId: string, studentId: string): Promise<StoredResult | null> {
  if (!isValidObjectId(quizId) || !isValidObjectId(studentId)) return null;

  await connectToDatabase();

  const resultDocument: ResultDocument | null = await QuizResult.findOne({ quizId, studentId }).lean();
  if (!resultDocument) return null;

  return {
    id: resultDocument._id.toString(),
    quizId: resultDocument.quizId.toString(),
    studentId: resultDocument.studentId.toString(),
    status: resultDocument.status,
    score: resultDocument.score,
    totalExpEarned: resultDocument.totalExpEarned,
    questionCount: resultDocument.questionCount ?? 0,
    answers: (resultDocument.answers ?? []).map((answer) => ({
      questionId: answer.questionId.toString(),
      studentAnswers: [...(answer.studentAnswers ?? [])],
      isCorrect: answer.isCorrect ?? false,
    })),
  };
}

/** Melempar error E11000 bila siswa sudah punya hasil untuk kuis ini (ditangani pemanggil). */
export async function createResult(input: NewResult, session?: ClientSession): Promise<void> {
  await connectToDatabase();

  await QuizResult.create(
    [
      {
        quizId: new mongoose.Types.ObjectId(input.quizId),
        studentId: new mongoose.Types.ObjectId(input.studentId),
        studentName: input.studentName,
        branchCode: input.branchCode,
        scheduleId: input.scheduleId === null ? null : new mongoose.Types.ObjectId(input.scheduleId),
        status: input.status,
        answers: input.answers.map((answer) => ({
          questionId: new mongoose.Types.ObjectId(answer.questionId),
          studentAnswers: [...answer.studentAnswers],
          isCorrect: answer.isCorrect,
        })),
        totalCorrect: input.totalCorrect,
        totalIncorrect: input.totalIncorrect,
        score: input.score,
        totalExpEarned: input.totalExpEarned,
        questionCount: input.questionCount,
        startTime: input.startTime,
        endTime: input.endTime,
        durationSeconds: input.durationSeconds,
      },
    ],
    withSession(session),
  );
}

/** Mengembalikan EXP yang pernah diberikan hasil itu (untuk ditarik kembali), atau null bila tidak ada hasil. */
export async function deleteResult(
  quizId: string,
  studentId: string,
  session?: ClientSession,
): Promise<{ readonly totalExpEarned: number } | null> {
  await connectToDatabase();

  const removedResult = await QuizResult.findOneAndDelete(
    { quizId, studentId },
    { projection: { totalExpEarned: 1 }, ...withSession(session) },
  ).lean();

  return removedResult ? { totalExpEarned: removedResult.totalExpEarned } : null;
}

export async function findResultsOfQuiz(quizId: string): Promise<readonly ResultScoreRow[]> {
  await connectToDatabase();

  const resultDocuments = await QuizResult.find({ quizId }).select("studentId score status").lean();

  return resultDocuments.map((resultDocument) => ({
    studentId: resultDocument.studentId.toString(),
    score: resultDocument.score,
    status: resultDocument.status,
  }));
}

export async function countResultsOfQuiz(quizId: string): Promise<number> {
  await connectToDatabase();

  return QuizResult.countDocuments({ quizId });
}

/** Tanpa populate soal: jumlah soal dari `questionCount` (hasil lama: banyaknya jawaban tersimpan). */
export async function findStudentHistory(
  studentId: string,
  limit: number,
): Promise<readonly HistoryRow[]> {
  await connectToDatabase();

  const rows = await QuizResult.aggregate<unknown>([
    { $match: { studentId: new mongoose.Types.ObjectId(studentId) } },
    { $sort: { createdAt: -1 } },
    { $limit: limit },
    {
      $project: {
        quizId: 1,
        scheduleId: 1,
        score: 1,
        createdAt: 1,
        questionCount: 1,
        answerCount: { $size: { $ifNull: ["$answers", []] } },
      },
    },
  ]);

  return rows.flatMap((row) => {
    const parsedRow = historyRowSchema.safeParse(row);
    if (!parsedRow.success) return [];

    const data = parsedRow.data;
    return [
      {
        id: data._id.toString(),
        quizId: data.quizId.toString(),
        scheduleId: data.scheduleId?.toString() ?? null,
        score: data.score,
        createdAt: data.createdAt,
        questionCount: data.questionCount > 0 ? data.questionCount : data.answerCount,
      },
    ];
  });
}

export const FINISHED_RESULT_STATUS = QUIZ_STATUS.COMPLETED;