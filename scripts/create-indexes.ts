import mongoose from "mongoose";

import LoginAttempt from "@/features/auth/models/login-attempt.model";
import User from "@/features/users/models/user.model";

async function main(): Promise<void> {
  const mongoUri = process.env.MONGODB_URI;
  if (!mongoUri) throw new Error("MONGODB_URI is not set.");

  try {
    await mongoose.connect(mongoUri);
    await Promise.all([User.createIndexes(), LoginAttempt.createIndexes()]);
    console.log("Indexes created.");
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

void main();