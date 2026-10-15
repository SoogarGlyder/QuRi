import mongoose, { Schema, type Model } from "mongoose";
import { DB_MODELS } from "@/core/config/database.const";

export interface ILoginAttempt {
  key: string;
  count: number;
  expiresAt: Date;
}

const loginAttemptSchema = new Schema<ILoginAttempt>({
  key: { type: String, required: true, unique: true, maxlength: 100 },
  count: { type: Number, required: true, default: 0, min: 0 },
  expiresAt: { type: Date, required: true },
});

// TTL: MongoDB menghapus dokumen setelah expiresAt (pembersih berjalan tiap ~60 detik).
loginAttemptSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const LoginAttempt =
  (mongoose.models[DB_MODELS.LOGIN_ATTEMPT] as Model<ILoginAttempt> | undefined) ??
  mongoose.model<ILoginAttempt>(DB_MODELS.LOGIN_ATTEMPT, loginAttemptSchema);

export default LoginAttempt;