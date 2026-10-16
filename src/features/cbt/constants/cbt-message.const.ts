import type { QuizAccessDenial } from "@/features/cbt/services/quiz-access-policy.service";

export const CBT_MESSAGE = {
  INVALID_INPUT: "Data kuis tidak valid. Periksa kembali isian Anda.",
  INVALID_ID: "ID tidak valid.",

  QUIZ_NOT_FOUND: "Kuis tidak ditemukan atau sudah ditutup.",
  QUIZ_NO_QUESTIONS: "Kuis ini belum memiliki soal.",
  ALREADY_SUBMITTED: "Anda sudah mengumpulkan kuis ini.",
  TIME_OVER: "Waktu pengerjaan sudah habis.",
  NO_ATTEMPT: "Mulai ujian terlebih dahulu sebelum mengumpulkan jawaban.",
  TIMED_OUT: "Waktu habis. Jawaban tidak diterima.",
  QUESTIONS_LOADED: "Soal berhasil dimuat",
  QUESTIONS_LOAD_FAILED: "Terjadi kesalahan server saat memuat soal.",
  SUBMITTED: "Ujian berhasil dikumpulkan!",
  SUBMIT_FAILED: "Sistem sibuk. Gagal memproses nilai kuis.",
  AVAILABLE: "Kuis tersedia",
  NOT_AVAILABLE: "Tidak ada kuis",
  AVAILABILITY_FAILED: "Gagal memeriksa ketersediaan kuis.",
  EXPLANATION_LOADED: "Pembahasan dimuat",
  EXPLANATION_DENIED: "Akses ditolak. Riwayat pengerjaan tidak ditemukan.",
  EXPLANATION_FAILED: "Terjadi kesalahan saat memuat pembahasan.",
  HISTORY_LOADED: "Riwayat dimuat",
  HISTORY_FAILED: "Gagal memuat riwayat kuis.",

  BANKS_LOADED: "Bank Soal berhasil dimuat.",
  BANKS_LOAD_FAILED: "Gagal memuat semua Bank Soal.",
  BANK_DETAIL_LOADED: "Detail Bank Soal dimuat.",
  BANK_DETAIL_FAILED: "Gagal memuat detail Bank Soal.",
  BANK_NOT_FOUND: "Bank Soal tidak ditemukan.",
  BANK_VIEW_DENIED: "Akses Ditolak: Anda tidak bisa melihat detail Bank Soal ini.",
  BANK_EDIT_DENIED: "Akses Ditolak: Anda tidak bisa mengedit Bank Soal ini.",
  BANK_DELETE_DENIED: "Akses Ditolak: Anda tidak bisa menghapus Bank Soal ini.",
  BANK_USE_DENIED: "Akses Ditolak: Anda tidak bisa memakai Bank Soal ini.",
  BANK_EMPTY: "Bank Soal ini belum memiliki soal.",
  BANK_SAVED: "Master Bank Soal berhasil disimpan!",
  BANK_SAVE_FAILED: "Gagal menyimpan master bank soal.",
  BANK_DELETED: "Master Bank Soal telah dihapus (Soft Delete).",
  BANK_DELETE_FAILED: "Gagal menghapus master bank soal.",

  SCHEDULE_NOT_FOUND: "Jadwal tidak ditemukan.",
  SCHEDULE_DENIED: "Akses Ditolak: Anda tidak berhak atas jadwal ini.",
  SCHEDULE_PAST: "Kuis tidak dapat dipasang pada jadwal yang sudah lewat.",
  QUIZ_APPLIED: "Soal Kelas berhasil diterapkan ke Jadwal!",
  QUIZ_APPLY_FAILED: "Gagal menerapkan soal ke jadwal.",
  QUIZ_STARTED_LOCK: "Ditolak: Sudah ada siswa yang mulai mengerjakan!",
  QUIZ_DISTRIBUTED: "Kuis Mandiri berhasil disebar ke siswa!",
  QUIZ_DISTRIBUTE_FAILED: "Gagal menyebar kuis mandiri.",
  UNKNOWN_STUDENTS: (count: number): string =>
    `${count} siswa tidak ditemukan atau tidak aktif di cabang Anda.`,
  QUIZ_REMOVED: "Kuis Kelas berhasil dilepas dari Jadwal.",
  QUIZ_REMOVE_FAILED: "Gagal melepas kuis.",
  NO_QUIZ_ON_SCHEDULE: "Belum ada kuis terpasang pada jadwal ini.",
  SCHEDULE_QUIZ_NONE: "Belum ada kuis terpasang",
  SCHEDULE_QUIZ_FOUND: "Kuis ditemukan",
  SCHEDULE_QUIZ_FAILED: "Gagal memeriksa status kuis.",

  RADAR_LOADED: "Data Radar CBT termuat.",
  RADAR_FAILED: "Gagal memuat status CBT.",
  STUDENT_NOT_IN_CLASS: "Siswa ini tidak terdaftar aktif di kelas jadwal tersebut.",
  RESET_NOTHING: "Siswa ini belum mengerjakan ujian.",
  RESET_DONE: (revertedExp: number): string =>
    revertedExp > 0
      ? `Riwayat ujian dihapus dan ${revertedExp} EXP ditarik kembali. Siswa dapat mengulang dari awal.`
      : "Riwayat ujian berhasil dihapus. Siswa dapat mengulang dari awal.",
  RESET_FAILED: "Gagal mereset ujian siswa.",
  FORCE_SUBMITTED: "Ujian ditutup paksa. Siswa diberi nilai 0.",
  FORCE_SUBMIT_FAILED: "Gagal menutup paksa ujian.",
} as const;

export const QUIZ_ACCESS_DENIAL_MESSAGE = {
  quiz_inactive: "Kuis tidak ditemukan atau sudah ditutup.",
  schedule_missing: "Data Kuis Kelas tidak valid: Jadwal tidak ditemukan.",
  branch_mismatch: "Akses Ditolak: Kuis ini berasal dari cabang lain.",
  wrong_class: "Akses Ditolak: Kuis ini ditujukan untuk kelas lain.",
  not_a_recipient: "Akses Ditolak: Anda tidak terdaftar sebagai penerima kuis ini.",
  unknown_target: "Akses Ditolak: Target kuis tidak dikenali.",
  no_attendance:
    "Akses Ditolak: Anda harus Check-In (Absen) di kelas terlebih dahulu untuk mengerjakan kuis ini.",
  schedule_ended: "Waktu pengerjaan kuis kelas ini sudah berakhir.",
} satisfies Record<QuizAccessDenial, string>;