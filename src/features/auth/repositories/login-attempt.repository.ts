import "server-only";

import { connectToDatabase } from "@/core/infrastructure/database/mongodb";
import LoginAttempt from "@/features/auth/models/login-attempt.model";

/** Atomik: upsert + $inc dalam satu operasi, aman terhadap request paralel. */
export async function incrementAttemptCount(key: string, expiresAt: Date): Promise<number> {
  await connectToDatabase();

  const attempt = await LoginAttempt.findOneAndUpdate(
    { key },
    { $inc: { count: 1 }, $setOnInsert: { expiresAt } },
    { upsert: true, returnDocument: "after", projection: { count: 1 } },
  ).lean();

  return attempt?.count ?? 1;
}

export async function getAttemptCount(key: string): Promise<number> {
  await connectToDatabase();

  const attempt = await LoginAttempt.findOne({ key }).select("count").lean();

  return attempt?.count ?? 0;
}

export async function deleteAttempt(key: string): Promise<void> {
  await connectToDatabase();

  await LoginAttempt.deleteOne({ key });
}