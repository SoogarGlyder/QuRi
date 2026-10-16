import "server-only";
import mongoose, { type ClientSession } from "mongoose";

import { isDuplicateKeyError } from "@/core/errors/error.util";
import { connectToDatabase } from "@/core/infrastructure/database/mongodb";
import { ATTEMPT_STATUS, type AttemptStatus } from "@/features/cbt/constants/cbt.const";
import QuizAttempt from "@/features/cbt/models/quiz-attempt.model";
import { isValidObjectId } from "@/shared/utils/validation.util";

export interface StoredAttempt {
  readonly id: string;
  readonly quizId: string;
  readonly studentId: string;
  readonly status: AttemptStatus;
  readonly startedAt: Date;
  readonly expiresAt: Date;
  readonly questionOrder: readonly string[];
}

export interface NewAttempt {
  readonly quizId: string;
  readonly studentId: string;
  readonly branchCode: string;
  readonly scheduleId: string | null;
  readonly startedAt: Date;
  readonly expiresAt: Date;
  readonly questionOrder: readonly string[];
}

export type CreateAttemptOutcome =
  | { readonly status: "created"; readonly attempt: StoredAttempt }
  | { readonly status: "duplicate" };

interface AttemptDocument {
  readonly _id: mongoose.Types.ObjectId;
  readonly quizId: mongoose.Types.ObjectId;
  readonly studentId: mongoose.Types.ObjectId;
  readonly status: AttemptStatus;
  readonly startedAt: Date;
  readonly expiresAt: Date;
  readonly questionOrder?: readonly mongoose.Types.ObjectId[];
}

function toStoredAttempt(document: AttemptDocument): StoredAttempt {
  return {
    id: document._id.toString(),
    quizId: document.quizId.toString(),
    studentId: document.studentId.toString(),
    status: document.status,
    startedAt: document.startedAt,
    expiresAt: document.expiresAt,
    questionOrder: (document.questionOrder ?? []).map((id) => id.toString()),
  };
}

export async function findAttempt(quizId: string, studentId: string): Promise<StoredAttempt | null> {
  if (!isValidObjectId(quizId) || !isValidObjectId(studentId)) return null;

  await connectToDatabase();

  const attemptDocument: AttemptDocument | null = await QuizAttempt.findOne({ quizId, studentId }).lean();

  return attemptDocument ? toStoredAttempt(attemptDocument) : null;
}

export async function createAttempt(input: NewAttempt): Promise<CreateAttemptOutcome> {
  await connectToDatabase();

  try {
    const createdAttempt = await QuizAttempt.create({
      quizId: new mongoose.Types.ObjectId(input.quizId),
      studentId: new mongoose.Types.ObjectId(input.studentId),
      branchCode: input.branchCode,
      scheduleId: input.scheduleId === null ? null : new mongoose.Types.ObjectId(input.scheduleId),
      startedAt: input.startedAt,
      expiresAt: input.expiresAt,
      questionOrder: input.questionOrder.map((id) => new mongoose.Types.ObjectId(id)),
    });

    return {
      status: "created",
      attempt: {
        id: createdAttempt._id.toString(),
        quizId: input.quizId,
        studentId: input.studentId,
        status: ATTEMPT_STATUS.RUNNING,
        startedAt: input.startedAt,
        expiresAt: input.expiresAt,
        questionOrder: input.questionOrder,
      },
    };
  } catch (error) {
    if (isDuplicateKeyError(error)) return { status: "duplicate" };
    throw error;
  }
}

/** Atomik: hanya satu pemanggil yang menutup percobaan yang masih berjalan, dan hanya dia yang berhak memberi EXP. */
export async function closeAttempt(input: {
  readonly attemptId: string;
  readonly studentId: string;
  readonly status: typeof ATTEMPT_STATUS.SUBMITTED | typeof ATTEMPT_STATUS.EXPIRED;
  readonly submittedAt: Date;
  readonly session: ClientSession;
}): Promise<boolean> {
  const result = await QuizAttempt.updateOne(
    { _id: input.attemptId, studentId: input.studentId, status: ATTEMPT_STATUS.RUNNING },
    { $set: { status: input.status, submittedAt: input.submittedAt } },
    { session: input.session },
  );

  return result.modifiedCount === 1;
}

export async function deleteAttempt(
  quizId: string,
  studentId: string,
  session?: ClientSession,
): Promise<boolean> {
  await connectToDatabase();

  const result = await QuizAttempt.deleteOne(
    { quizId, studentId },
    session === undefined ? {} : { session },
  );

  return result.deletedCount > 0;
}

export async function findAttemptsOfQuiz(quizId: string): Promise<readonly StoredAttempt[]> {
  await connectToDatabase();

  const attemptDocuments: AttemptDocument[] = await QuizAttempt.find({ quizId })
    .select("quizId studentId status startedAt expiresAt")
    .lean();

  return attemptDocuments.map(toStoredAttempt);
}

export async function countAttemptsOfQuiz(quizId: string): Promise<number> {
  await connectToDatabase();

  return QuizAttempt.countDocuments({ quizId });
}