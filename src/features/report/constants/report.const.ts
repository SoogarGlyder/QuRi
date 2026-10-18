export const REPORT_LIMIT = {
  MIN_YEAR: 2000,
  MAX_YEAR: 2100,
  MAX_STUDENT_SESSIONS: 1_000,
} as const;

/** Status baris kelas di rekap penggajian bila jurnal belum diisi. */
export const PAYROLL_PENDING_STATUS = "BELUM";

export const REPORT_MESSAGE = {
  INVALID_STUDENT_ID: "ID Siswa tidak valid.",
  INVALID_TEACHER_ID: "ID Pengajar tidak valid.",
  INVALID_PERIOD: "Parameter bulan/tahun tidak valid.",
  STUDENT_NOT_FOUND: "Siswa tidak ditemukan.",
  TEACHER_NOT_FOUND: "Pengajar tidak ditemukan.",
  STUDENT_LOADED: "Data rapor berhasil ditarik.",
  STUDENT_FAILED: "Gagal mengambil data rapor.",
  TEACHER_LOADED: "Data rapor pengajar ditarik.",
  TEACHER_FAILED: "Gagal mengambil data rapor pengajar.",
} as const;