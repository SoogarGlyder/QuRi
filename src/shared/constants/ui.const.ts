export const UI_CONFIG = {
  TOAST_DELAY_MS:      3_000,
  DEBOUNCE_DELAY_MS:   500,
  REFRESH_COOLDOWN_MS: 1_500,
} as const;

export const DATA_LIMIT = {
  DEFAULT_PAGINATION:  20,
  CLASS_PAGINATION:    3,
  CONSUL_PAGINATION:   5,
  MATERIAL_PAGINATION: 3,
} as const;

export const SYSTEM_LABEL = {
  NOT_ATTENDED:   "belum absen",
  EMPTY_DATA:     "-",
  REDIRECT_CLEAR: "clear=true",
  DEFAULT_SEARCH: "Ketik di sini...",
  ALL_CLASSES:    "Semua Kelas",
} as const;

export const SYSTEM_MESSAGE = {
  ACCESS_DENIED:   "Akses Ditolak! Anda tidak memiliki otoritas.",
  SESSION_EXPIRED: "Sesi berakhir, silakan login kembali.",
  SAVE_FAILED:     "Gagal menyimpan data ke database.",
  SAVE_SUCCESS:    "Data berhasil disimpan!",
} as const;