import "server-only";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";

import { AUTH_CONFIG } from "@/core/config/auth.const";
import { createLogger, serializeError } from "@/core/observability/logger";
import { PasswordHashingError } from "@/features/auth/errors/auth.error";
import { PASSWORD_POLICY } from "@/features/auth/constants/password-policy.const";

const logger = createLogger("password.service");

let dummyHashPromise: Promise<string> | undefined;

export function generateTemporaryPassword(): string {
  return randomBytes(AUTH_CONFIG.TEMPORARY_PASSWORD_BYTES).toString("hex");
}

/** Hash tiruan untuk menyamakan waktu respons saat user tidak ditemukan (anti user-enumeration). */
function getDummyHash(): Promise<string> {
  dummyHashPromise ??= bcrypt.hash(
    generateTemporaryPassword(),
    AUTH_CONFIG.SALT_ROUNDS,
  );
  return dummyHashPromise;
}

export async function hashPassword(plainPassword: string): Promise<string> {
  if (plainPassword.trim() === "") {
    throw new PasswordHashingError("Password must not be empty.");
  }

  if (Buffer.byteLength(plainPassword, "utf8") > PASSWORD_POLICY.MAX_BYTES) {
    throw new PasswordHashingError("Password exceeds the maximum supported length.");
  }

  try {
    return await bcrypt.hash(plainPassword, AUTH_CONFIG.SALT_ROUNDS);
  } catch (error) {
    logger.error("Failed to hash password.", { error: serializeError(error) });
    throw new PasswordHashingError("Failed to hash password.", { cause: error });
  }
}

/**
 * Berikan `null` bila user tidak ditemukan; fungsi tetap menjalankan satu
 * perbandingan bcrypt sehingga waktu responsnya tidak membocorkan keberadaan akun.
 */
export async function verifyPassword(
  plainPassword: string,
  hashedPassword: string | null | undefined,
): Promise<boolean> {
  try {
    const hashToCompare = hashedPassword ? hashedPassword : await getDummyHash();
    const isMatch = await bcrypt.compare(plainPassword, hashToCompare);

    return Boolean(hashedPassword) && isMatch;
  } catch (error) {
    logger.error("Password verification failed.", { error: serializeError(error) });
    return false;
  }
}