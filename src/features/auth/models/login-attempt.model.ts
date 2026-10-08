import mongoose, { Schema, type Model } from "mongoose";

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
  (mongoose.models.LoginAttempt as Model<ILoginAttempt>) ||
  mongoose.model<ILoginAttempt>("LoginAttempt", loginAttemptSchema);

export default LoginAttempt;