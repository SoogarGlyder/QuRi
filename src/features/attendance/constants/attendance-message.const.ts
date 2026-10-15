/** Alasan penolakan scan. Fungsi menerima `detail` (kelas, menit, jarak) untuk pesan dinamis. */
export const SCAN_REJECTION_MESSAGE = {
  QR_UNRECOGNIZED: () => "Barcode tidak valid atau tidak dikenali.",
  QR_INVALID: () => "QR kelas tidak valid. Minta guru menampilkan QR terbaru.",
  QR_EXPIRED: () => "QR kelas sudah kedaluwarsa. Pindai QR terbaru di layar guru.",
  SCHEDULE_NOT_FOUND: () => "Sesi kelas tidak ditemukan.",
  SCHEDULE_INVALID_TIME: () => "Jam sesi kelas tidak valid. Hubungi admin.",
  BRANCH_MISMATCH: () => "Akses Ditolak! Ini QR jadwal dari cabang lain.",
  SCHEDULE_NOT_TODAY: () => "Barcode kedaluwarsa.",
  WRONG_CLASS: (targetClass: string) => `QR ini khusus kelas ${targetClass}.`,
  TOO_EARLY: (minutes: string) => `Scan dibuka ${minutes} menit sebelum kelas dimulai.`,
  CLASS_ENDED: () => "Gagal! Sesi kelas sudah berakhir.",
  TOO_SHORT: (minutes: string) => `Belum ${minutes} menit. Mohon tunggu.`,
  ALREADY_COMPLETED: () => "Kehadiran Anda untuk sesi ini sudah tercatat.",
  ALREADY_CHECKED_IN: () => "Anda sudah check-in. Scan lagi untuk check-out.",
  CONSULTATION_ONGOING: () => "Anda masih memiliki sesi konsul yang berjalan.",
  SUBJECT_REQUIRED: () => "Pilih Mata Pelajaran konsul dahulu!",
  TEACHER_REQUIRED: () => "Pilih Pengajar Pendamping konsul dahulu!",
  COMPANION_INVALID: () => "Pengajar pendamping tidak valid atau bukan dari cabang yang sama.",
  PROFILE_MISSING: () => "Data siswa tidak ditemukan.",
  LOCATION_REQUIRED: () => "Aktifkan lokasi untuk melakukan absensi.",
  LOCATION_INACCURATE: () => "Sinyal GPS kurang akurat. Coba lagi di tempat terbuka.",
  LOCATION_STALE: () => "Data lokasi sudah lama. Coba scan lagi.",
  LOCATION_OUTSIDE: (meters: string) => `Anda berada di luar area absensi (± ${meters} m dari lokasi).`,
  LOCATION_INVALID: () => "Data lokasi tidak valid. Coba lagi.",
  LOCATION_NOT_CONFIGURED: () => "Lokasi cabang belum dikonfigurasi. Hubungi admin.",
} satisfies Record<string, (detail: string) => string>;

export type ScanRejectionReason = keyof typeof SCAN_REJECTION_MESSAGE;

/** Catatan yang tersimpan di StudySession.notes. */
export const SESSION_NOTE = {
  STALE_AUTO_CLOSED: "Ditutup otomatis: lupa check-out",
  CONSULTATION_TOO_SHORT: (minimum: number): string => `Dibatalkan: durasi di bawah ${minimum} menit`,
  DURATION_CAPPED: (maximum: number): string => `Durasi dibatasi ${maximum} menit`,
  DAILY_EXP_CAP_REACHED: "Batas EXP konsul harian tercapai",
  FORCE_STOPPED: (minutes: number): string => `Dihentikan manual oleh Admin (${minutes} menit)`,
  FORCE_STOPPED_PENALTY: "Dihentikan manual (pinalti: lupa scan)",
} as const;

export const ATTENDANCE_MESSAGE = {
  INVALID_INPUT: "Data absensi tidak valid.",
  SCAN_FAILED: "Terjadi gangguan sistem absensi.",
  CLASS_CHECKED_IN: (lateMinutes: number): string =>
    lateMinutes > 0
      ? `Check-in Berhasil! (Terlambat ${lateMinutes}m)`
      : "Check-in Berhasil! Tepat Waktu!",
  CLASS_CHECKED_OUT: (exp: number): string => `Check-out Berhasil! +${exp} EXP`,
  CONSULTATION_STARTED: (subject: string): string => `Sesi Konsul ${subject} dimulai.`,
  CONSULTATION_FINISHED: (exp: number, wasExpCapped: boolean): string =>
    wasExpCapped
      ? `Sesi Konsul Selesai! +${exp} EXP (batas EXP konsul harian tercapai)`
      : `Sesi Konsul Selesai! +${exp} EXP`,
  CONSULTATION_CANCELLED: (minimum: number): string =>
    `Sesi Konsul dibatalkan (durasi kurang dari ${minimum} menit).`,
  TEACHERS_LOADED: "Daftar guru berhasil dimuat.",
  TEACHERS_LOAD_FAILED: "Gagal memuat daftar guru pendamping.",
  QR_ISSUED: "QR absensi dibuat.",
  QR_FAILED: "Gagal membuat QR absensi.",
  QR_SCHEDULE_NOT_TODAY: "QR hanya tersedia pada hari jadwal berlangsung.",
  SCHEDULE_NOT_FOUND: "Jadwal tidak ditemukan.",
  SCHEDULE_BRANCH_MISMATCH: "Jadwal ini milik cabang lain.",
  SCHEDULE_INVALID_TIME: "Jam jadwal tidak valid. Perbaiki data jadwal terlebih dahulu.",
  MANUAL_RECORDED: "Absen manual berhasil.",
  MANUAL_FAILED: "Gagal melakukan absen manual.",
  STUDENT_NOT_FOUND: "Akses Ditolak: Siswa bukan dari cabang Anda.",
  SESSION_NOT_FOUND: "Sesi tidak ditemukan.",
  SESSION_NOT_RUNNING: "Sesi ini tidak sedang berjalan.",
  DURATION_EXCEEDS_ELAPSED: "Durasi melebihi waktu sesi berjalan.",
  FORCE_STOPPED: (durationMinutes: number): string =>
    durationMinutes === 0 ? "Sesi dihentikan (PINALTI)." : `Sesi dihentikan (${durationMinutes} Menit).`,
  FORCE_STOP_FAILED: "Gagal menghentikan sesi.",
  HISTORY_LOADED: "Riwayat konsul dimuat",
  HISTORY_FAILED: "Gagal memuat riwayat konsul.",
  DELETED_STUDENT: "Siswa Terhapus",
} as const;

export const STAFF_REJECTION_MESSAGE = {
  QR_INVALID: () => "Barcode Staf tidak valid.",
  ALREADY_CLOCKED_IN: () => "Anda sudah Clock-In. Scan lagi untuk Clock-Out.",
  ALREADY_CLOCKED_OUT: () => "Anda sudah melakukan Clock-Out hari ini.",
  CLOCK_OUT_TOO_SOON: (minutes: string) =>
    `Clock-Out baru bisa dilakukan minimal ${minutes} menit setelah Clock-In.`,
  LOCATION_REQUIRED: SCAN_REJECTION_MESSAGE.LOCATION_REQUIRED,
  LOCATION_INACCURATE: SCAN_REJECTION_MESSAGE.LOCATION_INACCURATE,
  LOCATION_STALE: SCAN_REJECTION_MESSAGE.LOCATION_STALE,
  LOCATION_OUTSIDE: SCAN_REJECTION_MESSAGE.LOCATION_OUTSIDE,
  LOCATION_INVALID: SCAN_REJECTION_MESSAGE.LOCATION_INVALID,
  LOCATION_NOT_CONFIGURED: SCAN_REJECTION_MESSAGE.LOCATION_NOT_CONFIGURED,
} satisfies Record<string, (detail: string) => string>;

export type StaffRejectionReason = keyof typeof STAFF_REJECTION_MESSAGE;

export const STAFF_MESSAGE = {
  SCAN_FAILED: "Gagal memproses absen pengajar.",
  CLOCKED_IN: "Clock-In Berhasil! Selamat bertugas.",
  CLOCKED_OUT: "Clock-Out Berhasil! Terima kasih atas kerja keras Anda hari ini.",
} as const;