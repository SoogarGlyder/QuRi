// auth/utils/password-form.util.ts
import { PASSWORD_POLICY } from "@/features/auth/constants/password-policy.const";
import { PROFILE_UI_MESSAGE } from "@/features/auth/constants/profile-ui-message.const";

/** Pesan galat (bahasa pengguna) atau null bila isian boleh dikirim. Server tetap penentu akhir. */
export function validatePasswordChange(input: {
  readonly currentPassword: string;
  readonly newPassword: string;
  readonly confirmation: string;
}): string | null {
  const newPassword = input.newPassword.trim();

  if (input.currentPassword.trim() === "") return PROFILE_UI_MESSAGE.CURRENT_REQUIRED;
  if (newPassword.length < PASSWORD_POLICY.MIN_LENGTH) return PROFILE_UI_MESSAGE.PASSWORD_TOO_SHORT(PASSWORD_POLICY.MIN_LENGTH);
  if (new TextEncoder().encode(newPassword).length > PASSWORD_POLICY.MAX_BYTES) return PROFILE_UI_MESSAGE.PASSWORD_TOO_LONG;
  if (newPassword === input.currentPassword.trim()) return PROFILE_UI_MESSAGE.PASSWORD_UNCHANGED;

  return newPassword === input.confirmation.trim() ? null : PROFILE_UI_MESSAGE.PASSWORD_MISMATCH;
}