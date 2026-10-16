import mongoose, { Schema, type Document, type Model } from "mongoose";

import { DB_MODELS } from "@/core/config/database.const";
import { CBT_LIMIT } from "@/features/cbt/constants/cbt-limit.const";
import { questionSubSchema, type IQuestion } from "@/features/cbt/models/question.subschema";
import { SUBJECT_OPTIONS } from "@/features/learning/constants/academic.const";
import { QUANTUM_BRANCHES } from "@/features/users/constants/branch.const";

export interface IQuestionBank extends Document {
  readonly _id: mongoose.Types.ObjectId;
  title: string;
  subjectName: string;
  readonly branchCode: string;
  readonly creatorId: mongoose.Types.ObjectId;
  creatorName: string;
  isOfficial: boolean;
  /** Penanda soft delete. */
  isActive: boolean;
  durationMinutes: number;
  questions: IQuestion[];
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

const questionBankSchema = new Schema<IQuestionBank>(
  {
    title: { type: String, required: true, trim: true, maxlength: CBT_LIMIT.MAX_TITLE_LENGTH },
    subjectName: { type: String, required: true, enum: SUBJECT_OPTIONS, trim: true },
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
    // Salinan (denormalisasi): TIDAK immutable agar user-name-sync dapat memperbaruinya.
    creatorName: { type: String, required: true, trim: true, maxlength: 100 },
    isOfficial: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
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

questionBankSchema.index({ branchCode: 1, isActive: 1, createdAt: -1 });
questionBankSchema.index({ creatorId: 1, isActive: 1, createdAt: -1 });
questionBankSchema.index({ branchCode: 1, isOfficial: 1, isActive: 1 });
questionBankSchema.index({ title: "text", subjectName: "text" });

const QuestionBank =
  (mongoose.models[DB_MODELS.QUESTION_BANK] as Model<IQuestionBank> | undefined) ??
  mongoose.model<IQuestionBank>(DB_MODELS.QUESTION_BANK, questionBankSchema);

export default QuestionBank;