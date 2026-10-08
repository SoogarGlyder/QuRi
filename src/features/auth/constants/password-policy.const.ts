/** Bebas server-only agar schema password bisa dipakai form klien. */
export const PASSWORD_POLICY = {
  MIN_LENGTH: 8,
  /** bcrypt hanya membaca 72 byte pertama; sisanya diabaikan tanpa peringatan. */
  MAX_BYTES: 72,
} as const;