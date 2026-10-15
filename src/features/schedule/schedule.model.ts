import mongoose, { Schema, type Document, type Model } from "mongoose";

import { DB_MODELS } from "@/core/config/database.const";
import {
  CLASS_OPTIONS,
  SUBJECT_OPTIONS,
} from "@/features/learning/constants/academic.const";
import { SCHEDULE_LIMIT } from "@/features/schedule/constants/schedule-limit.const";
import { QUANTUM_BRANCHES } from "@/features/users/constants/branch.const";
import { USER_FIELD_LIMIT } from "@/features/users/constants/user-validation.const";
import { MEDIA_CONFIG } from "@/shared/constants/media.const";
import { TIME_PATTERN } from "@/shared/constants/time.const";
import { isAllowedStorageUrl } from "@/shared/utils/validation.util";

// Interface disusun ulang dari skema (bagian atas file asli terpotong); cocokkan dengan aslinya.
export interface ISchedule extends Document {
  readonly _id: mongoose.Types.ObjectId;
  readonly branchCode: string;
  readonly targetClass: string;
  readonly date: Date;
  readonly subjectName: string;
  readonly meetingNumber: number;
  readonly teacherId: mongoose.Types.ObjectId;
  teacherName: string;
  teacherCode: string;
  startTime: string;
  endTime: string;
  chapter?: string | null;
  subChapter?: string | null;
  boardGallery: string[];
  groupPhoto?: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

function isOfficialStorageUrl(value: string): boolean {
  return isAllowedStorageUrl(value, { allowedHosts: [MEDIA_CONFIG.OFFICIAL_DOMAIN] });
}

const scheduleSchema = new Schema<ISchedule>(
  {
    branchCode: {
      type: String,
      required: true,
      enum: Object.values(QUANTUM_BRANCHES).map((branch) => branch.id),
      default: QUANTUM_BRANCHES.CENTER.id,
      trim: true,
      maxlength: 20,
      immutable: true,
    },
    targetClass: { type: String, required: true, enum: CLASS_OPTIONS, trim: true },
    date: { type: Date, required: true },
    subjectName: { type: String, required: true, enum: SUBJECT_OPTIONS, trim: true },
    meetingNumber: { type: Number, required: true, min: 1, immutable: true },
    teacherId: { type: Schema.Types.ObjectId, ref: DB_MODELS.USER, required: true },
    // Salinan (denormalisasi): TIDAK immutable agar user-name-sync dapat memperbaruinya.
    teacherName: { type: String, required: true, trim: true, maxlength: USER_FIELD_LIMIT.NAME_MAX_LENGTH },
    teacherCode: { type: String, required: true, trim: true, maxlength: USER_FIELD_LIMIT.TEACHER_CODE_MAX_LENGTH },
    startTime: {
      type: String,
      required: true,
      trim: true,
      match: [TIME_PATTERN, "Format jam mulai tidak valid. Gunakan format HH:mm (contoh: 14:30)"],
    },
    endTime: {
      type: String,
      required: true,
      trim: true,
      match: [TIME_PATTERN, "Format jam selesai tidak valid. Gunakan format HH:mm (contoh: 16:00)"],
    },
    chapter: { type: String, default: null, trim: true, maxlength: 255 },
    subChapter: { type: String, default: null, trim: true, maxlength: 255 },
    boardGallery: {
      type: [
        {
          type: String,
          trim: true,
          maxlength: SCHEDULE_LIMIT.MAX_PHOTO_URL_LENGTH,
          validate: { validator: isOfficialStorageUrl, message: "URL foto papan tulis tidak valid." },
        },
      ],
      default: [],
      validate: {
        validator: (photos: readonly string[]) => photos.length <= SCHEDULE_LIMIT.MAX_BOARD_PHOTOS,
        message: `Maksimal ${SCHEDULE_LIMIT.MAX_BOARD_PHOTOS} foto papan tulis.`,
      },
    },
    groupPhoto: {
      type: String,
      default: null,
      trim: true,
      maxlength: SCHEDULE_LIMIT.MAX_PHOTO_URL_LENGTH,
      validate: {
        validator: (value: string | null) => !value || isOfficialStorageUrl(value),
        message: "URL foto kelompok tidak valid.",
      },
    },
  },
  { timestamps: true },
);

// "HH:mm" dapat dibandingkan secara leksikografis. Hook ini hanya berjalan pada save();
// update lewat updateOne perlu runValidators + pengecekan di service.
scheduleSchema.pre("validate", function (): void {
  if (this.startTime && this.endTime && this.endTime <= this.startTime) {
    this.invalidate("endTime", "Jam selesai harus setelah jam mulai.");
  }
});

scheduleSchema.index({ teacherId: 1, date: 1 });
scheduleSchema.index({ branchCode: 1, targetClass: 1, date: 1 });
scheduleSchema.index({ branchCode: 1, date: 1, teacherId: 1 });
scheduleSchema.index({ branchCode: 1, teacherId: 1, date: -1 });

const Schedule =
  (mongoose.models[DB_MODELS.SCHEDULE] as Model<ISchedule> | undefined) ??
  mongoose.model<ISchedule>(DB_MODELS.SCHEDULE, scheduleSchema);

export default Schedule;