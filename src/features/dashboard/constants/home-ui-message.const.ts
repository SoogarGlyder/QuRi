// dashboard/constants/home-ui-message.const.ts
export const HOME_UI_MESSAGE = {
  NETWORK: "Terjadi kesalahan jaringan. Coba lagi.",
  QUIZ_LOAD_FAILED: "Kuis hari ini gagal dimuat. Tarik data lagi lewat tombol Beranda.",
  LEADERBOARD_FAILED: "Klasemen gagal dimuat.",
  QUIZ_LIST_EMPTY: "Yeay! Tidak ada kuis untukmu saat ini.",
} as const;
export const QUIZ_PASSING_SCORE = 70;