import mongoose, { Schema, Document, Model } from "mongoose";
import { USER_ROLE, USER_STATUS, TEACHER_RANK } from "../users/constants/users.const";
import { QUANTUM_BRANCHES } from "@/features/users/constants/branch.const";
import { CLASS_OPTIONS, STUDY_DAY_OPTIONS, SESSION_HOUR_OPTIONS } from "../learning/constants/academic.const";
import { GAMIFICATION } from "../gamification/constants/gamification.const";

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
  phoneNumber: string;
  role: string;
  status: string;
  readonly branchCode: string;
  rank: string;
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
    name: { type: String, required: [true, "Nama wajib diisi."], trim: true, maxlength: 100 },
    participantId: { type: String, required: true, unique: true, trim: true, maxlength: 50, immutable: true },
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      maxlength: 50,
      immutable: true, 
      match: [/^[a-z0-9_.-]+$/, "Format username tidak valid."],
    },
    password: { type: String, required: true, select: false },
    phoneNumber: {
      type: String,
      required: true,
      trim: true,
      maxlength: 20,
      match: [/^(08|628)\d{8,13}$/, "Format nomor HP harus diawali 08 atau 628."],
    },
    role: { type: String, enum: Object.values(USER_ROLE).map((p) => p.id), default: USER_ROLE.STUDENT.id },
    status: { type: String, enum: Object.values(USER_STATUS), default: USER_STATUS.ACTIVE },
    branchCode: {
      type: String,
      required: true,
      enum: Object.values(QUANTUM_BRANCHES).map((c) => c.id),
      default: QUANTUM_BRANCHES.CENTER.id,
      trim: true,
      maxlength: 20,
      immutable: true,
    },
    rank: { type: String, enum: Object.values(TEACHER_RANK), default: TEACHER_RANK.FREELANCE },
    isTutor: { type: Boolean, default: false },
    assignedClasses: { type: [String], enum: CLASS_OPTIONS, default: [] },
    studentClass: { type: String, enum: CLASS_OPTIONS, default: null, trim: true, maxlength: 50 },
    teacherCode: { type: String, default: null, trim: true, maxlength: 50 },
    studyDays: { type: String, enum: STUDY_DAY_OPTIONS, default: null, trim: true, maxlength: 100 },
    sessionHour: { type: String, enum: SESSION_HOUR_OPTIONS, default: null, trim: true, maxlength: 100 },
    totalExp: { type: Number, default: 0, min: 0 },
    badges: [
      {
        _id: false,
        badgeId: { type: String, enum: Object.keys(GAMIFICATION.BADGE_DICTIONARY), required: true, trim: true, maxlength: 50 },
        earnedAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

userSchema.index({ branchCode: 1, role: 1 });
userSchema.index({ branchCode: 1, role: 1, studentClass: 1 });
userSchema.index({ branchCode: 1, role: 1, teacherCode: 1 });
userSchema.index({ branchCode: 1, totalExp: -1 });
userSchema.index({ isTutor: 1 });
userSchema.index({ name: 1 });

const User = (mongoose.models.User as Model<IUser>) || mongoose.model<IUser>("User", userSchema);
export default User;