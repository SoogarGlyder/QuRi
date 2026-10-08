import { z } from "zod";

import { AUTH_CONFIG } from "@/core/config/auth.const";

const MIN_PASSWORD_LENGTH = 8;

/**
 * Untuk membuat atau mengganti password (BUKAN untuk login, agar akun lama
 * dengan password pendek tetap bisa masuk). Sesuaikan batas minimum dengan kebijakan Anda.
 * bcrypt hanya membaca 72 byte pertama, sisanya diabaikan tanpa peringatan.
 */
export const passwordSchema = z
  .string()
  .min(MIN_PASSWORD_LENGTH, `Password minimal ${MIN_PASSWORD_LENGTH} karakter.`)
  .refine(
    (value) =>
      Buffer.byteLength(value, "utf8") <= AUTH_CONFIG.BCRYPT_MAX_PASSWORD_BYTES,
    { message: "Password terlalu panjang." },
  );