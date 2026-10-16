import mongoose, { Schema, type Document, type Model } from "mongoose";

import { DB_MODELS } from "@/core/config/database.const";
import { CBT_LIMIT } from "@/features/cbt/constants/cbt-limit.const";
import {
  QUIZ_CATEGORY,
  QUIZ_TARGET_TYPE,
  type QuizCategory,
  type QuizTargetType,
} from "@/features/cbt/constants/cbt.const";
import { questionSubSchema, type IQuestion } from "@/features/cbt/models/question.subschema";
import { QUANTUM_BRANCHES } from "@/features/users/constants/branch.const";

/** CLASS → nama kelas (string). SPECIFIC_STUDENTS → daftar id siswa. */
export type QuizTarget = string | readonly string[];

export interface IQuiz extends Document {
  readonly _id: mongoose.Types.ObjectId;
  quizCategory: QuizCategory;
  readonly scheduleId?: mongoose.Types.ObjectId | null;
  targetType?: QuizTargetType;
  target?: QuizTarget;
  title: string;
  sourceBankId?: mongoose.Types.ObjectId | null;
  readonly branchCode: string;
  readonly creatorId: mongoose.Types.ObjectId;
  creatorName: string;
  isActive: boolean;
  randomizeQuestions: boolean;
  randomizeOptions: boolean;
  durationMinutes: number;
  questions: IQuestion[];
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

const quizSchema = new Schema<IQuiz>(
  {
    quizCategory: {
      type: String,
      enum: Object.values(QUIZ_CATEGORY),
      required: true,
      default: QUIZ_CATEGORY.CLASS,
    },
    title: { type: String, required: true, trim: true, maxlength: CBT_LIMIT.MAX_TITLE_LENGTH },
    scheduleId: { type: Schema.Types.ObjectId, ref: DB_MODELS.SCHEDULE, default: null, immutable: true },
    targetType: { type: String, enum: Object.values(QUIZ_TARGET_TYPE) },
    target: { type: Schema.Types.Mixed },
    // Dibuka (tidak immutable): kuis kelas bisa diterapkan ulang dari bank lain sebelum ada yang mengerjakan.
    sourceBankId: { type: Schema.Types.ObjectId, ref: DB_MODELS.QUESTION_BANK, default: null },
    branchCode: {
      type: String,
      required: true,
      enum: Object.values(QUANTUM_BRANCHES).map((branch) => branch.id),
      default: QUANTUM_BRANCHES.CENTER.id,
      trim: true,
      maxlength: 20,
      immutable: true,
    },
    creatorId: { type: Schema.Types.ObjectId, ref: DB_MODELS.USER, required: true, immutable: true },
    creatorName: { type: String, required: true, trim: true, maxlength: 100 },
    isActive: { type: Boolean, default: true },
    randomizeQuestions: { type: Boolean, default: false },
    randomizeOptions: { type: Boolean, default: false },
    durationMinutes: {
      type: Number,
      default: CBT_LIMIT.DEFAULT_DURATION_MINUTES,
      min: CBT_LIMIT.MIN_DURATION_MINUTES,
      max: CBT_LIMIT.MAX_DURATION_MINUTES,
    },
    questions: [questionSubSchema],
  },
  { timestamps: true },
);

quizSchema.index({ branchCode: 1, creatorId: 1, isActive: 1 });
quizSchema.index({ branchCode: 1, isActive: 1, createdAt: -1 });
// Satu kuis kelas per jadwal (menutup balapan penerapan ganda). Gagal dibuat bila data lama ganda: lihat migrasi 004.
quizSchema.index(
  { scheduleId: 1 },
  {
    unique: true,
    partialFilterExpression: { quizCategory: QUIZ_CATEGORY.CLASS, scheduleId: { $type: "objectId" } },
  },
);

const Quiz =
  (mongoose.models[DB_MODELS.QUIZ] as Model<IQuiz> | undefined) ??
  mongoose.model<IQuiz>(DB_MODELS.QUIZ, quizSchema);

export default Quiz;