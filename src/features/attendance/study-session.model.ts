import mongoose, { Schema, type Document, type Model } from "mongoose";

import { DB_MODELS } from "@/core/config/database.const";
import {
  ATTENDANCE_CONFIG,
  SESSION_STATUS,
  SESSION_TYPE,
  type SessionStatusId,
  type SessionType,
} from "@/features/attendance/constants/attendance.const";
import { QUANTUM_BRANCHES } from "@/features/users/constants/branch.const";

export interface IStudySession extends Document {
  readonly _id: mongoose.Types.ObjectId;
  readonly branchCode: string;
  readonly studentId: mongoose.Types.ObjectId;
  studentName: string;
  readonly sessionType: SessionType;
  scheduleId?: mongoose.Types.ObjectId | null;
  subjectName?: string | null;
  companionTeacherId?: mongoose.Types.ObjectId | null;
  companionTeacherName?: string | null;
  readonly startTime: Date;
  endTime?: Date | null;
  status: SessionStatusId;
  /** Catatan bebas (alasan izin, dihentikan manual, dibatasi). Tidak lagi dititipkan di `status`. */
  notes?: string | null;
  /** EXP yang diberikan pada sesi ini. Jejak audit dan dasar rekonsiliasi totalExp. */
  earnedExp: number;
  lateMinutes: number;
  extraConsulMinutes: number;
  testScore?: number | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

const studySessionSchema = new Schema<IStudySession>(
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
    studentId: {
      type: Schema.Types.ObjectId,
      ref: DB_MODELS.USER,
      required: true,
      immutable: true,
    },
    // Salinan nama (denormalisasi): sengaja TIDAK immutable agar user-name-sync dapat memperbaruinya.
    studentName: { type: String, required: true, trim: true, maxlength: 100 },
    sessionType: {
      type: String,
      required: true,
      lowercase: true,
      enum: Object.values(SESSION_TYPE),
      trim: true,
      immutable: true,
    },
    scheduleId: { type: Schema.Types.ObjectId, ref: DB_MODELS.SCHEDULE, default: null },
    subjectName: { type: String, default: null, trim: true, maxlength: 100 },
    companionTeacherId: { type: Schema.Types.ObjectId, ref: DB_MODELS.USER, default: null },
    companionTeacherName: { type: String, default: null, trim: true, maxlength: 100 },
    startTime: { type: Date, default: Date.now, immutable: true },
    endTime: { type: Date, default: null },
    status: {
      type: String,
      lowercase: true,
      enum: Object.values(SESSION_STATUS).map((status) => status.id),
      default: SESSION_STATUS.ONGOING.id,
      trim: true,
    },
    notes: {
      type: String,
      default: null,
      trim: true,
      maxlength: ATTENDANCE_CONFIG.SESSION_NOTES_MAX_LENGTH,
    },
    earnedExp: { type: Number, default: 0, min: 0 },
    lateMinutes: { type: Number, default: 0, min: 0 },
    extraConsulMinutes: { type: Number, default: 0, min: 0 },
    testScore: { type: Number, default: null, min: 0, max: 100 },
  },
  { timestamps: true },
);

studySessionSchema.index({ branchCode: 1, studentId: 1, startTime: -1 });
studySessionSchema.index({ branchCode: 1, startTime: -1, studentId: 1 });
studySessionSchema.index({ branchCode: 1, studentId: 1, status: 1, startTime: -1 });
studySessionSchema.index({ branchCode: 1, sessionType: 1, subjectName: 1, startTime: -1 });
studySessionSchema.index({ branchCode: 1, companionTeacherId: 1, sessionType: 1, startTime: -1 });
studySessionSchema.index({ scheduleId: 1 });

// Satu siswa hanya boleh punya satu sesi per jadwal (menutup balapan check-in ganda).
studySessionSchema.index(
  { studentId: 1, scheduleId: 1 },
  { unique: true, partialFilterExpression: { scheduleId: { $type: "objectId" } } },
);
// Satu siswa hanya boleh punya satu konsul yang sedang berjalan.
studySessionSchema.index(
  { studentId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      sessionType: SESSION_TYPE.CONSULTATION,
      status: SESSION_STATUS.ONGOING.id,
    },
  },
);

const StudySession =
  (mongoose.models[DB_MODELS.STUDY_SESSION] as Model<IStudySession> | undefined) ??
  mongoose.model<IStudySession>(DB_MODELS.STUDY_SESSION, studySessionSchema);

export default StudySession;