import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { DB_MODELS } from "@/core/config/database.const";

const SOURCE_ROOT = path.resolve(process.cwd(), "src");
const MODEL_FILE_SUFFIX = ".model.ts";

// Menangkap mongoose.model("X"), mongoose.model<T>("X"), mongoose.models["X"], dan mongoose.models.X.
const HARDCODED_MODEL_NAME_PATTERN =
  /mongoose\.model(?:s\.[A-Za-z_$]|s\[\s*["'`]|(?:<[^>]*>)?\(\s*["'`])/;

function listModelFiles(): readonly string[] {
  return readdirSync(SOURCE_ROOT, { recursive: true })
    .filter((entry) => entry.endsWith(MODEL_FILE_SUFFIX))
    .map((entry) => entry.split(path.sep).join("/"));
}

describe("database model registry", () => {
  it("uses unique model names", () => {
    const modelNames = Object.values(DB_MODELS);

    expect(new Set(modelNames).size).toBe(modelNames.length);
  });

  it("finds model files (guards against a broken directory scan)", () => {
    expect(listModelFiles().length).toBeGreaterThan(0);
  });

  // Daftar kegagalan di sini = daftar kerja: tambahkan nama modelnya ke DB_MODELS
  // (persis sama dengan nama lama agar koleksi tidak berpindah), lalu pakai konstantanya.
  it("never hardcodes a model name inside a model file", () => {
    const filesWithHardcodedNames = listModelFiles().filter((file) =>
      HARDCODED_MODEL_NAME_PATTERN.test(readFileSync(path.join(SOURCE_ROOT, file), "utf8")),
    );

    expect(filesWithHardcodedNames).toEqual([]);
  });
});