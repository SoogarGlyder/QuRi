import mongoose, { Schema, type Document, type Model } from "mongoose";

import { DB_MODELS } from "@/core/config/database.const";
import { CBT_LIMIT } from "@/features/cbt/constants/cbt-limit.const";
import { QUIZ_STATUS, type QuizStatus } from "@/features/cbt/constants/cbt.const";
import { QUANTUM_BRANCHES } from "@/features/users/constants/branch.const";

export interface IAnswerHistory {
  readonly questionId: mongoose.Types.ObjectId;
  readonly studentAnswers: string[];
  readonly isCorrect: boolean;
}

export interface IQuizResult extends Document {
  readonly _id: mongoose.Types.ObjectId;
  readonly quizId: mongoose.Types.ObjectId;
  readonly studentId: mongoose.Types.ObjectId;
  studentName: string;
  /** Kosong pada hasil lama sampai migrasi 004 dijalankan. */
  readonly branchCode: string;
  readonly scheduleId?: mongoose.Types.ObjectId | null;
  status: QuizStatus;
  readonly answers: IAnswerHistory[];
  readonly totalCorrect: number;
  readonly totalIncorrect: number;
  readonly score: number;
  readonly totalExpEarned: number;
  /** Jumlah soal pada saat dikerjakan. Dasar membedakan pengumpulan lengkap dari parsial. */
  readonly questionCount: number;
  readonly startTime: Date;
  endTime: Date | null;
  durationSeconds: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

const answerHistorySchema = new Schema<IAnswerHistory>(
  {
    questionId: { type: Schema.Types.ObjectId, required: true },
    studentAnswers: [{ type: String, trim: true, maxlength: CBT_LIMIT.MAX_ANSWER_LENGTH }],
    isCorrect: { type: Boolean, default: false },
  },
  { _id: false },
);

const quizResultSchema = new Schema<IQuizResult>(
  {
    quizId: { type: Schema.Types.ObjectId, ref: DB_MODELS.QUIZ, required: true, immutable: true },
    studentId: { type: Schema.Types.ObjectId, ref: DB_MODELS.USER, required: true, immutable: true },
    // Salinan nama (denormalisasi): sengaja TIDAK immutable agar user-name-sync dapat memperbaruinya.
    studentName: { type: String, required: true, trim: true, maxlength: 100 },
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
    status: { type: String, enum: Object.values(QUIZ_STATUS), default: QUIZ_STATUS.COMPLETED },
    answers: [answerHistorySchema],
    totalCorrect: { type: Number, default: 0, min: 0 },
    totalIncorrect: { type: Number, default: 0, min: 0 },
    score: { type: Number, default: 0, min: 0, max: 100 },
    totalExpEarned: { type: Number, default: 0, min: 0 },
    questionCount: { type: Number, default: 0, min: 0 },
    startTime: { type: Date, default: Date.now, immutable: true },
    endTime: { type: Date, default: null },
    durationSeconds: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true },
);

quizResultSchema.index({ quizId: 1, studentId: 1 }, { unique: true });
quizResultSchema.index({ scheduleId: 1 });
quizResultSchema.index({ studentId: 1, createdAt: -1 });

const QuizResult =
  (mongoose.models[DB_MODELS.QUIZ_RESULT] as Model<IQuizResult> | undefined) ??
  mongoose.model<IQuizResult>(DB_MODELS.QUIZ_RESULT, quizResultSchema);

export default QuizResult;