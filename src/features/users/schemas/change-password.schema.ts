import { z } from "zod";

import { PASSWORD_POLICY } from "@/features/auth/constants/password-policy.const";
import { passwordSchema } from "@/features/auth/schemas/password.schema";

/** Kedua nilai di-trim, konsisten dengan login dan pembuatan akun. */
export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string()
      .trim()
      .min(1, "Password saat ini wajib diisi.")
      .max(PASSWORD_POLICY.MAX_INPUT_LENGTH, "Password terlalu panjang."),
    newPassword: z.string().trim().pipe(passwordSchema),
  })
  .refine(({ currentPassword, newPassword }) => currentPassword !== newPassword, {
    path: ["newPassword"],
    message: "Password baru tidak boleh sama dengan password saat ini.",
  });

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;