import mongoose, { Schema, Document, Model } from "mongoose";
import { SESSION_TYPE, SESSION_STATUS } from "./features/attendance/constants/attendance.const";
import { QUANTUM_BRANCHES } from "./features/users/constants/branch.const";
import { DB_MODELS } from "./core/config/database.const";
import { IUser } from "./features/auth/user.model";

// ============================================================================
// INTERFACE
// ============================================================================
export interface IStudySession extends Document {
  readonly _id: mongoose.Types.ObjectId;
  readonly branchCode: string; 
  readonly studentId: mongoose.PopulatedDoc<IUser>; 
  readonly studentName: string;
  readonly sessionType: string; 
  scheduleId?: mongoose.Types.ObjectId | string | null;
  subjectName?: string | null;
  companionTeacherId?: mongoose.PopulatedDoc<IUser> | null; 
  companionTeacherName?: string | null;
  readonly startTime: Date;
  endTime?: Date | null;
  status: string;
  lateMinutes: number;
  extraConsulMinutes: number;
  testScore?: number | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

// ============================================================================
// SCHEMA
// ============================================================================
const studySessionSchema = new Schema<IStudySession>(
  {
    // --- BRANCH ISOLATION ---
    branchCode: {
      type: String,
      required: true,
      enum: Object.values(QUANTUM_BRANCHES).map((c) => c.id),
      default: QUANTUM_BRANCHES.CENTER.id,
      trim: true,
      maxlength: 20,
      immutable: true,
    },

    // --- STUDENT & SESSION IDENTITY ---
    studentId: {
      type: Schema.Types.ObjectId,
      ref: DB_MODELS.USER,
      required: true,
      immutable: true,
    },
    studentName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    sessionType: {
      type: String,
      required: true,
      lowercase: true,
      enum: Object.values(SESSION_TYPE), 
      trim: true,
      immutable: true, 
    },
    scheduleId: {
      type: Schema.Types.ObjectId,
      ref: DB_MODELS.SCHEDULE,
      default: null,
    },

    // --- ACADEMIC INFO ---
    subjectName: {
      type: String,
      default: null,
      trim: true,
      maxlength: 100,
    },
    companionTeacherId: {
      type: Schema.Types.ObjectId,
      ref: DB_MODELS.USER, 
      default: null,
    },
    companionTeacherName: {
      type: String,
      default: null,
      trim: true,
      maxlength: 100,
    },

    // --- TIME & STATUS TRACKING ---
    startTime: { 
      type: Date, 
      default: Date.now,
      immutable: true,
    },
    endTime: { type: Date, default: null },

    status: {
      type: String,
      lowercase: true,
      enum: Object.values(SESSION_STATUS).map((s) => s.id),
      default: SESSION_STATUS.ONGOING.id,
      trim: true,
    },

    // --- ADDITIONAL STATS ---
    lateMinutes: { type: Number, default: 0, min: 0 },
    extraConsulMinutes: { type: Number, default: 0, min: 0 },
    testScore: { type: Number, default: null, min: 0, max: 100 },
  },
  { timestamps: true }
);

// ============================================================================
// INDEXES
// ============================================================================
studySessionSchema.index({ branchCode: 1, studentId: 1, startTime: -1 });
studySessionSchema.index({ branchCode: 1, startTime: -1, studentId: 1 });
studySessionSchema.index({ branchCode: 1, studentId: 1, status: 1, startTime: -1 });
studySessionSchema.index({ branchCode: 1, sessionType: 1, subjectName: 1, startTime: -1 });
studySessionSchema.index({ branchCode: 1, companionTeacherId: 1, sessionType: 1, startTime: -1 });
studySessionSchema.index({ scheduleId: 1 });

// ============================================================================
// MODEL EXPORT
// ============================================================================
const StudySession =
  (mongoose.models[DB_MODELS.STUDY_SESSION] as Model<IStudySession>) ||
  mongoose.model<IStudySession>(DB_MODELS.STUDY_SESSION, studySessionSchema);

export default StudySession;