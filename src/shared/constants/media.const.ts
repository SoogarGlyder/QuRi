const BYTES_PER_MEGABYTE = 1024 * 1024;
const MAX_UPLOAD_SIZE_MB = 5;

// Diketik `readonly string[]` agar `.includes(file.type)` tetap valid
// (tuple literal dari `as const` menolak argumen bertipe string).
const ALLOWED_IMAGE_TYPES: readonly string[] = ["image/jpeg", "image/png", "image/webp"];

export const MEDIA_CONFIG = {
  MAX_UPLOAD_SIZE_MB,
  MAX_UPLOAD_SIZE_BYTES: MAX_UPLOAD_SIZE_MB * BYTES_PER_MEGABYTE,
  ALLOWED_IMAGE_TYPES,
  /** Host layanan, bukan konfigurasi per-environment. Gabungkan dengan requiredPathPrefix (nama cloud). */
  OFFICIAL_DOMAIN: "res.cloudinary.com",
  STORAGE_FOLDERS: {
    JOURNAL:    "jurnal-pembelajaran",
    ATTENDANCE: "bukti-absen",
    PROFILE:    "foto-user",
  },
} as const;