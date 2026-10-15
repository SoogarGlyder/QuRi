export const PASSWORD_POLICY = {
  MIN_LENGTH: 8,
  /** bcrypt hanya membaca 72 byte pertama; sisanya diabaikan tanpa peringatan. */
  MAX_BYTES: 72,
  /** Batas input mentah (mencegah string raksasa dihash). */
  MAX_INPUT_LENGTH: 128,
} as const;