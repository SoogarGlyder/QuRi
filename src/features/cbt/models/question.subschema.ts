import type mongoose from "mongoose";
import { Schema } from "mongoose";

import { CBT_LIMIT } from "@/features/cbt/constants/cbt-limit.const";
import { QUESTION_TYPE, type QuestionType } from "@/features/cbt/constants/cbt.const";

export interface IOption {
  readonly label: string;
  readonly text: string;
}

export interface IQuestion {
  readonly _id?: mongoose.Types.ObjectId;
  readonly questionType: QuestionType;
  readonly questionText: string;
  readonly imageUrl?: string | null;
  readonly options: IOption[];
  readonly correctAnswers: string[];
  readonly expWeight: number;
  readonly explanation?: string | null;
  readonly optionsCount?: number;
}

/**
 * Aturan isi soal (jumlah opsi, kunci vs opsi, jenis soal) ditegakkan oleh Zod
 * (question-bank.schema), bukan validator model: validator berbasis `this` salah konteks pada update.
 */
export const questionSubSchema = new Schema<IQuestion>(
  {
    questionType: {
      type: String,
      enum: Object.values(QUESTION_TYPE),
      default: QUESTION_TYPE.MULTIPLE_CHOICE,
      trim: true,
    },
    questionText: { type: String, required: true, trim: true, maxlength: CBT_LIMIT.MAX_QUESTION_TEXT_LENGTH },
    imageUrl: { type: String, default: null, trim: true, maxlength: CBT_LIMIT.MAX_IMAGE_URL_LENGTH },
    options: [
      {
        _id: false,
        label: { type: String, trim: true, maxlength: CBT_LIMIT.MAX_OPTION_LABEL_LENGTH },
        text: { type: String, trim: true, maxlength: CBT_LIMIT.MAX_OPTION_TEXT_LENGTH },
      },
    ],
    correctAnswers: { type: [String], required: true },
    expWeight: { type: Number, default: CBT_LIMIT.DEFAULT_EXP_WEIGHT, min: 0 },
    explanation: { type: String, default: null, trim: true, maxlength: CBT_LIMIT.MAX_EXPLANATION_LENGTH },
  },
  {
    // Jaring pengaman: kunci dan pembahasan tidak ikut bila dokumen Mongoose (bukan lean) terserialisasi.
    toJSON: {
      virtuals: true,
      transform: (_document, result) => {
        delete result.correctAnswers;
        delete result.explanation;
        return result;
      },
    },
    toObject: { virtuals: true },
  },
);

questionSubSchema.virtual("optionsCount").get(function (this: IQuestion) {
  return this.options?.length ?? 0;
});