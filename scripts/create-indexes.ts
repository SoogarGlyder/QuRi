/**
 * Membuat semua indeks model di database target. Wajib dijalankan saat deploy,
 * karena connector memakai `autoIndex: false` di production.
 *
 * Model ditemukan otomatis dari src/**\/*.model.ts, jadi model baru tidak bisa terlewat.
 * `createIndexes()` hanya MEMBUAT indeks yang belum ada (tidak menghapus apa pun).
 *
 *   npx tsx --env-file=.env.local scripts/create-indexes.ts
 */

import { readdir } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

import mongoose from "mongoose";

const SOURCE_ROOT = path.resolve(process.cwd(), "src");
const MODEL_FILE_SUFFIX = ".model.ts";

async function findModelFiles(): Promise<readonly string[]> {
  const entries = await readdir(SOURCE_ROOT, { recursive: true });

  return entries
    .filter((entry) => entry.endsWith(MODEL_FILE_SUFFIX))
    .map((entry) => path.join(SOURCE_ROOT, entry));
}

function describeFailure(reason: unknown): string {
  return reason instanceof Error ? reason.message : String(reason);
}

async function main(): Promise<void> {
  try {
    const mongoUri = process.env.MONGODB_URI;
    if (!mongoUri) throw new Error("MONGODB_URI is not set.");

    const modelFiles = await findModelFiles();
    await Promise.all(modelFiles.map((file) => import(pathToFileURL(file).href)));

    const models = Object.values(mongoose.models);
    if (models.length === 0) throw new Error("No Mongoose models were found under src/.");

    await mongoose.connect(mongoUri);

    const results = await Promise.allSettled(
      models.map((model) => model.createIndexes()),
    );

    results.forEach((result, index) => {
      const modelName = models[index]?.modelName ?? "unknown";

      if (result.status === "fulfilled") {
        console.log(`OK      ${modelName}`);
        return;
      }

      console.error(`FAILED  ${modelName}: ${describeFailure(result.reason)}`);
      process.exitCode = 1;
    });
  } catch (error) {
    console.error(describeFailure(error));
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

void main();