export const LEADERBOARD_LIMIT = 10;
export const LEADERBOARD_CACHE_SECONDS = 60;

export const LEADERBOARD_FALLBACK = {
  STUDENT_NAME: "Siswa Quantum",
  STUDENT_CLASS: "N/A",
  RANK_TITLE: "Masih Pemanasan",
} as const;

export const LEADERBOARD_MESSAGE = {
  LOADED: "Klasemen bulan ini dimuat.",
  LOAD_FAILED: "Gagal memproses data klasemen.",
  INVALID_FILTER: "Filter kelas tidak valid.",
} as const;