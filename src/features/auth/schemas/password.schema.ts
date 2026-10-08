import { z } from "zod";

import { PASSWORD_POLICY } from "@/features/auth/constants/password-policy.const";

const textEncoder = new TextEncoder();

/**
 * Untuk membuat atau mengganti password (bukan untuk login, agar akun lama dengan
 * password pendek tetap bisa masuk). TextEncoder tersedia di browser dan Node.
 */
export const passwordSchema = z
  .string()
  .min(PASSWORD_POLICY.MIN_LENGTH, `Password minimal ${PASSWORD_POLICY.MIN_LENGTH} karakter.`)
  .refine((value) => textEncoder.encode(value).length <= PASSWORD_POLICY.MAX_BYTES, {
    message: "Password terlalu panjang.",
  });