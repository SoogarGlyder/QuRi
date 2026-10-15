import mongoose, { Schema, type Document, type Model } from "mongoose";

import { GAMIFICATION } from "@/features/gamification/constants/gamification.const";
import {
  CLASS_OPTIONS,
  SESSION_HOUR_OPTIONS,
  STUDY_DAY_OPTIONS,
} from "@/features/learning/constants/academic.const";
import { QUANTUM_BRANCHES } from "@/features/users/constants/branch.const";
import {
  PHONE_NUMBER_PATTERN,
  USER_FIELD_LIMIT,
  USERNAME_PATTERN,
} from "@/features/users/constants/user-validation.const";
import {
  TEACHER_RANK,
  USER_ROLE,
  USER_STATUS,
  type TeacherRank,
  type UserRole,
  type UserStatus,
} from "@/features/users/constants/users.const";
import { DB_MODELS } from "@/core/config/database.const";

export interface IBadge {
  readonly badgeId: string;
  readonly earnedAt: Date;
}

export interface IUser extends Document {
  readonly _id: mongoose.Types.ObjectId;
  name: string;
  readonly participantId: string;
  readonly username: string;
  password?: string;
  passwordChangedAt: Date | null;
  phoneNumber: string;
  role: UserRole;
  status: UserStatus;
  readonly branchCode: string;
  rank: TeacherRank;
  isTutor: boolean;
  assignedClasses: string[];
  studentClass: string | null;
  teacherCode: string | null;
  studyDays: string | null;
  sessionHour: string | null;
  totalExp: number;
  badges: IBadge[];
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: [true, "Nama wajib diisi."], trim: true, maxlength: USER_FIELD_LIMIT.NAME_MAX_LENGTH },
    participantId: { type: String, required: true, unique: true, trim: true, maxlength: USER_FIELD_LIMIT.PARTICIPANT_ID_MAX_LENGTH, immutable: true },
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      maxlength: USER_FIELD_LIMIT.USERNAME_MAX_LENGTH,
      immutable: true,
      match: [USERNAME_PATTERN, "Format username tidak valid."],
    },
    password: { type: String, required: true, select: false },
    passwordChangedAt: { type: Date, default: null },
    phoneNumber: {
      type: String,
      required: true,
      trim: true,
      maxlength: USER_FIELD_LIMIT.PHONE_NUMBER_MAX_LENGTH,
      match: [PHONE_NUMBER_PATTERN, "Format nomor HP harus diawali 08 atau 628."],
    },
    role: { type: String, enum: Object.values(USER_ROLE).map((role) => role.id), default: USER_ROLE.STUDENT.id },
    status: { type: String, enum: Object.values(USER_STATUS), default: USER_STATUS.ACTIVE },
    branchCode: {
      type: String,
      required: true,
      enum: Object.values(QUANTUM_BRANCHES).map((branch) => branch.id),
      default: QUANTUM_BRANCHES.CENTER.id,
      trim: true,
      maxlength: 20,
      immutable: true,
    },
    rank: { type: String, enum: Object.values(TEACHER_RANK), default: TEACHER_RANK.FREELANCE },
    isTutor: { type: Boolean, default: false },
    assignedClasses: { type: [String], enum: CLASS_OPTIONS, default: [] },
    studentClass: { type: String, enum: CLASS_OPTIONS, default: null, trim: true, maxlength: USER_FIELD_LIMIT.STUDENT_CLASS_MAX_LENGTH },
    teacherCode: { type: String, default: null, trim: true, maxlength: USER_FIELD_LIMIT.TEACHER_CODE_MAX_LENGTH },
    studyDays: { type: String, enum: STUDY_DAY_OPTIONS, default: null, trim: true, maxlength: USER_FIELD_LIMIT.SCHEDULE_TEXT_MAX_LENGTH },
    sessionHour: { type: String, enum: SESSION_HOUR_OPTIONS, default: null, trim: true, maxlength: USER_FIELD_LIMIT.SCHEDULE_TEXT_MAX_LENGTH },
    totalExp: { type: Number, default: 0, min: 0 },
    badges: [
      {
        _id: false,
        badgeId: { type: String, enum: Object.keys(GAMIFICATION.BADGE_DICTIONARY), required: true, trim: true, maxlength: 50 },
        earnedAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true },
);

userSchema.index({ branchCode: 1, role: 1 });
userSchema.index({ branchCode: 1, role: 1, studentClass: 1 });
userSchema.index({ branchCode: 1, role: 1, teacherCode: 1 });
userSchema.index({ branchCode: 1, totalExp: -1 });
userSchema.index({ isTutor: 1 });
userSchema.index({ name: 1 });
// Baru: mendukung pencarian login dan menutup race condition kode pengajar ganda.
userSchema.index({ phoneNumber: 1 });
userSchema.index(
  { teacherCode: 1 },
  { unique: true, partialFilterExpression: { teacherCode: { $type: "string" } } },
);

const User =
  (mongoose.models[DB_MODELS.USER] as Model<IUser> | undefined) ??
  mongoose.model<IUser>(DB_MODELS.USER, userSchema);

export default User;