/**
 * @fileoverview Type-safe helpers for `unknown` values caught in catch blocks.
 */

/**
 * Pesan error mentah. HANYA untuk debugging lokal.
 * Untuk log gunakan `serializeError` (menyamarkan kredensial dan menyertakan name/stack).
 * Jangan pernah mengirim hasilnya ke klien.
 */
export function getErrorMessage(error: unknown, fallback: string = "Unknown error"): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  if (error !== null && error !== undefined) return String(error);
  return fallback;
}

/** `true` bila error berasal dari pelanggaran unique index MongoDB (E11000). */
export function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}