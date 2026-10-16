import mongoose, { Schema, type Document, type Model } from "mongoose";

import { DB_MODELS } from "@/core/config/database.const";
import { ATTEMPT_STATUS, type AttemptStatus } from "@/features/cbt/constants/cbt.const";
import { QUANTUM_BRANCHES } from "@/features/users/constants/branch.const";

/** Satu percobaan per siswa per kuis. Waktu mulai dan batas akhir ditentukan server. */
export interface IQuizAttempt extends Document {
  readonly _id: mongoose.Types.ObjectId;
  readonly quizId: mongoose.Types.ObjectId;
  readonly studentId: mongoose.Types.ObjectId;
  readonly branchCode: string;
  readonly scheduleId?: mongoose.Types.ObjectId | null;
  status: AttemptStatus;
  readonly startedAt: Date;
  readonly expiresAt: Date;
  submittedAt?: Date | null;
  /** Urutan soal yang dilayani ke siswa ini (acak bila kuis mengacak soal). */
  readonly questionOrder: mongoose.Types.ObjectId[];
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

const quizAttemptSchema = new Schema<IQuizAttempt>(
  {
    quizId: { type: Schema.Types.ObjectId, ref: DB_MODELS.QUIZ, required: true, immutable: true },
    studentId: { type: Schema.Types.ObjectId, ref: DB_MODELS.USER, required: true, immutable: true },
    branchCode: {
      type: String,
      required: true,
      enum: Object.values(QUANTUM_BRANCHES).map((branch) => branch.id),
      default: QUANTUM_BRANCHES.CENTER.id,
      trim: true,
      maxlength: 20,
      immutable: true,
    },
    scheduleId: { type: Schema.Types.ObjectId, ref: DB_MODELS.SCHEDULE, default: null, immutable: true },
    status: { type: String, enum: Object.values(ATTEMPT_STATUS), default: ATTEMPT_STATUS.RUNNING },
    startedAt: { type: Date, default: Date.now, immutable: true },
    expiresAt: { type: Date, required: true, immutable: true },
    submittedAt: { type: Date, default: null },
    questionOrder: { type: [Schema.Types.ObjectId], default: [], immutable: true },
  },
  { timestamps: true },
);

quizAttemptSchema.index({ quizId: 1, studentId: 1 }, { unique: true });

const QuizAttempt =
  (mongoose.models[DB_MODELS.QUIZ_ATTEMPT] as Model<IQuizAttempt> | undefined) ??
  mongoose.model<IQuizAttempt>(DB_MODELS.QUIZ_ATTEMPT, quizAttemptSchema);

export default QuizAttempt;