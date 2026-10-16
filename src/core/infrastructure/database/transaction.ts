import "server-only";
import mongoose, { type ClientSession } from "mongoose";

import { connectToDatabase } from "@/core/infrastructure/database/mongodb";

/**
 * Transaksi BERURUTAN (jangan Promise.all di dalamnya). `connection.transaction` mengulang otomatis
 * untuk error transien dan membatalkan semuanya bila ada yang gagal. Butuh MongoDB replica set.
 */
export async function runInTransaction<T>(work: (session: ClientSession) => Promise<T>): Promise<T> {
  await connectToDatabase();

  return mongoose.connection.transaction(work);
}