// cbt/constants/exam-ui.const.ts
export const EXAM_UI = {
  MAX_VIOLATIONS: 3,
  DRAFT_SAVE_DELAY_MS: 500,
  TICK_MS: 1_000,
  NOTICE_VISIBLE_MS: 3_000,
  WARN_AT_SECONDS: [300, 60, 30],
} as const;

export const EXAM_MESSAGE = {
  NETWORK: "Koneksi terputus. Jawabanmu tersimpan di perangkat. Sambungkan internet lalu coba lagi.",
  REFUSED: "Server menolak jawabanmu.",
  COPY_BLOCKED: "Tindakan menyalin dilarang selama ujian!",
  SUBMITTING: "Mengumpulkan jawaban...",
  UNKNOWN_TYPE: "Jenis soal ini belum didukung. Hubungi pengajarmu.",
} as const;

export const QUIZ_CARD_STATUS = { AVAILABLE: "available", COMPLETED: "completed", CLOSED: "closed" } as const;
export type QuizCardStatus = (typeof QUIZ_CARD_STATUS)[keyof typeof QUIZ_CARD_STATUS];