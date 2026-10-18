export const DASHBOARD_LIMIT = {
  MAX_HISTORY_ITEMS: 3_000,
  MAX_STUDENT_HISTORY_ITEMS: 500,
} as const;

export const DASHBOARD_MESSAGE = {
  INVALID_INPUT: "Rentang tanggal tidak valid.",
  LOAD_FAILED: "Gagal memuat data dashboard.",
  ADMIN_LOADED: "Data dashboard dimuat.",
  ADMIN_NO_STUDENTS: "Tidak ada data siswa.",
  STUDENT_LOADED: "Data dashboard siswa dimuat.",
  STUDENT_NOT_FOUND: "Data siswa tidak ditemukan.",
  TEACHER_LOADED: "Data dashboard pengajar dimuat.",
} as const;