import mongoose, { Schema, type Document, type Model } from "mongoose";

import { DB_MODELS } from "@/core/config/database.const";
import { QUANTUM_BRANCHES } from "@/features/users/constants/branch.const";
import { USER_FIELD_LIMIT } from "@/features/users/constants/user-validation.const";
import { MANUAL_STAFF_ATTENDANCE } from "@/features/attendance/constants/attendance.const";

const WORK_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export interface ILocationScan {
  readonly lat?: number | null;
  readonly lng?: number | null;
  readonly accuracyMeters?: number | null;
  readonly capturedAt?: Date | null;
}

export interface IExtraClassHistory {
  readonly scheduleId?: mongoose.Types.ObjectId;
  readonly extraMinutes?: number;
}

export interface ITeacherAttendance extends Document {
  readonly _id: mongoose.Types.ObjectId;
  readonly branchCode: string;
  readonly teacherId: mongoose.Types.ObjectId;
  teacherName: string;
  readonly clockIn: Date;
  /** Tanggal kerja (YYYY-MM-DD, zona Jakarta). Kosong pada rekaman lama sampai migrasi 002 dijalankan. */
  readonly workDate?: string | null;
  clockOut?: Date | null;
  clockInLocation?: ILocationScan;
  clockOutLocation?: ILocationScan;
  extraClassHistory?: IExtraClassHistory[];
  totalExtraMinutesDaily: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  /** Jejak audit: true bila rekaman dibuat Admin lewat input manual, bukan scan QR (presensi memengaruhi honor). */
  readonly isManualInput: boolean;
  readonly manualNotes?: string | null;
  readonly inputtedById?: mongoose.Types.ObjectId | null;
}

const locationScanSchema = new Schema<ILocationScan>(
  {
    lat: { type: Number, default: null },
    lng: { type: Number, default: null },
    accuracyMeters: { type: Number, default: null, min: 0 },
    capturedAt: { type: Date, default: null },
  },
  { _id: false },
);

const extraClassHistorySchema = new Schema<IExtraClassHistory>(
  {
    scheduleId: { type: Schema.Types.ObjectId, ref: DB_MODELS.SCHEDULE, immutable: true },
    extraMinutes: { type: Number, default: 0, min: 0 },
  },
  { _id: false },
);

const teacherAttendanceSchema = new Schema<ITeacherAttendance>(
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
    teacherId: { type: Schema.Types.ObjectId, ref: DB_MODELS.USER, required: true, immutable: true },
    // Salinan nama (denormalisasi): sengaja TIDAK immutable agar user-name-sync dapat memperbaruinya.
    teacherName: { type: String, required: true, trim: true, maxlength: USER_FIELD_LIMIT.NAME_MAX_LENGTH },
    clockIn: { type: Date, required: true, default: Date.now, immutable: true },
    // Belum `required`: rekaman lama belum punya nilainya. Jadikan required setelah migrasi 002.
    workDate: { type: String, default: null, match: WORK_DATE_PATTERN, immutable: true },
    clockOut: { type: Date, default: null },
    clockInLocation: { type: locationScanSchema, default: () => ({}) },
    clockOutLocation: { type: locationScanSchema, default: () => ({}) },
    extraClassHistory: [extraClassHistorySchema],
    totalExtraMinutesDaily: { type: Number, default: 0, min: 0 },
    isManualInput: { type: Boolean, default: false, immutable: true },
    manualNotes: { type: String, default: null, trim: true, maxlength: MANUAL_STAFF_ATTENDANCE.MAX_NOTE_LENGTH, immutable: true },
    inputtedById: { type: Schema.Types.ObjectId, ref: DB_MODELS.USER, default: null, immutable: true },
  },
  { timestamps: true },
);

teacherAttendanceSchema.index({ branchCode: 1, teacherId: 1, clockIn: -1 });
teacherAttendanceSchema.index({ branchCode: 1, clockIn: -1 });

// Satu rekaman per guru per hari kerja (menutup balapan clock-in ganda).
teacherAttendanceSchema.index(
  { teacherId: 1, workDate: 1 },
  { unique: true, partialFilterExpression: { workDate: { $type: "string" } } },
);

const TeacherAttendance =
  (mongoose.models[DB_MODELS.TEACHER_ATTENDANCE] as Model<ITeacherAttendance> | undefined) ??
  mongoose.model<ITeacherAttendance>(DB_MODELS.TEACHER_ATTENDANCE, teacherAttendanceSchema);

export default TeacherAttendance;