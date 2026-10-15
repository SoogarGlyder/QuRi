import mongoose, { Schema, type Document, type Model } from "mongoose";

import { DB_MODELS } from "@/core/config/database.const";
import {
  GAMIFICATION,
  type MissionCode,
} from "@/features/gamification/constants/gamification.const";
import { QUANTUM_BRANCHES } from "@/features/users/constants/branch.const";

const validMissionCodes = GAMIFICATION.MISSION_POOL.map(({ missionCode }) => missionCode);

export interface IMissionEntry {
  readonly missionCode: MissionCode;
  readonly title: string;
  readonly target: number;
  readonly expBonus: number;
  progress: number;
  isCompleted: boolean;
  isClaimed: boolean;
  completedAt?: Date | null;
  claimedAt?: Date | null;
}

/** @deprecated Gunakan IMissionEntry. */
export type IMissionList = IMissionEntry;

export interface IStudentMission extends Document {
  readonly _id: mongoose.Types.ObjectId;
  readonly studentId: mongoose.Types.ObjectId;
  /** Awal hari menurut zona Jakarta (00:00 WIB). */
  readonly date: Date;
  readonly branchCode: string;
  missionList: IMissionEntry[];
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

const studentMissionSchema = new Schema<IStudentMission>(
  {
    studentId: { type: Schema.Types.ObjectId, ref: DB_MODELS.USER, required: true, immutable: true },
    date: { type: Date, required: true, immutable: true },
    branchCode: {
      type: String,
      required: true,
      enum: Object.values(QUANTUM_BRANCHES).map((branch) => branch.id),
      default: QUANTUM_BRANCHES.CENTER.id,
      trim: true,
      maxlength: 20,
      immutable: true,
    },
    // Subdokumen sengaja tanpa _id: misi dikenali lewat `missionCode` (unik per hari).
    missionList: [
      {
        _id: false,
        missionCode: { type: String, required: true, enum: validMissionCodes, trim: true, maxlength: 50 },
        title: { type: String, required: true, trim: true, maxlength: 255 },
        target: { type: Number, required: true, min: 0 },
        progress: { type: Number, default: 0, min: 0 },
        isCompleted: { type: Boolean, default: false },
        isClaimed: { type: Boolean, default: false },
        expBonus: { type: Number, required: true, min: 0 },
        completedAt: { type: Date, default: null },
        claimedAt: { type: Date, default: null },
      },
    ],
  },
  { timestamps: true },
);

// Satu siswa hanya punya satu dokumen misi per hari.
studentMissionSchema.index({ studentId: 1, date: 1 }, { unique: true });
studentMissionSchema.index({ studentId: 1, createdAt: -1 });
studentMissionSchema.index({ branchCode: 1, date: -1 });

const StudentMission =
  (mongoose.models[DB_MODELS.STUDENT_MISSION] as Model<IStudentMission> | undefined) ??
  mongoose.model<IStudentMission>(DB_MODELS.STUDENT_MISSION, studentMissionSchema);

export default StudentMission;