import { z } from "zod";

const MAX_IDENTIFIER_LENGTH = 64;
const MAX_LOGIN_PASSWORD_LENGTH = 128;

const strictLoginSchema = z.object({
  identifier: z.string().min(1).max(MAX_IDENTIFIER_LENGTH),
  password: z.string().min(1).max(MAX_LOGIN_PASSWORD_LENGTH),
});

/**
 * Menerima field lama (`username`, `phoneNumber`) sebagai fallback selama form diperbarui;
 * hapus setelah semua klien mengirim `identifier`.
 * Password di-trim agar konsisten dengan hash yang dibuat sebelumnya (semua jalur pembuatan di-trim).
 */
export const loginInputSchema = z
  .object({
    identifier: z.string().optional(),
    username: z.string().optional(),
    phoneNumber: z.string().optional(),
    password: z.string().optional(),
  })
  .transform(({ identifier, username, phoneNumber, password }) => ({
    identifier:
      [identifier, username, phoneNumber]
        .map((value) => value?.trim() ?? "")
        .find((value) => value !== "") ?? "",
    password: password?.trim() ?? "",
  }))
  .pipe(strictLoginSchema);

export type LoginInput = z.infer<typeof loginInputSchema>;