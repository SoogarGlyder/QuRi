export const STAFF_ATTENDANCE_ADMIN_LIMIT = { MIN_YEAR: 2020, MAX_YEAR: 2100, LIST_LIMIT: 10_000 } as const;

export const STAFF_ATTENDANCE_ADMIN_MESSAGE = {
  INVALID_INPUT: "Data presensi tidak valid. Periksa kembali isian Anda.",
  INVALID_PERIOD: "Periode tidak valid.",
  INVALID_ID: "ID presensi tidak valid.",
  TEACHER_NOT_FOUND: "Akses Ditolak: Staf tidak ditemukan di cabang Anda.",
  FUTURE_DATE: "Tanggal tidak boleh di masa depan.",
  OUT_OF_PERIOD: "Tanggal berada di luar tahun ajaran.",
  DUPLICATE: "Staf ini sudah punya presensi pada tanggal tersebut.",
  INVALID_TIME_CONFIG: "Jam presensi manual belum diatur dengan benar.",
  INJECTED: "Presensi staf berhasil disuntikkan.",
  INJECT_FAILED: "Gagal menyuntikkan presensi staf.",
  LOADED: "OK",
  LOAD_FAILED: "Gagal memuat presensi staf.",
  NOT_FOUND: "Data presensi tidak ditemukan di cabang Anda.",
  DELETED: "Presensi staf dihapus.",
  DELETE_FAILED: "Gagal menghapus presensi staf.",
} as const;