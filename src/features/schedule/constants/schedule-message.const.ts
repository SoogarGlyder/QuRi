import type { JournalSkipReason } from "@/features/schedule/types/journal.type";

export const SCHEDULE_MESSAGE = {
  INVALID_INPUT: "Data jadwal tidak valid. Periksa kembali isian Anda.",
  INVALID_ID: "ID Jadwal tidak valid.",
  NOT_FOUND: "Jadwal tidak ditemukan.",
  SCHEDULES_LOADED: "Jadwal berhasil dimuat.",
  SCHEDULES_LOAD_FAILED: "Gagal memuat master jadwal.",
  TEACHERS_LOADED: "Data pengajar berhasil dimuat.",
  TEACHERS_LOAD_FAILED: "Gagal mengambil data pengajar.",
  UPDATED: "Jadwal berhasil diperbarui.",
  UPDATE_FAILED: "Gagal mengedit jadwal.",
  DELETED: "Jadwal berhasil dihapus.",
  DELETE_FAILED: "Gagal menghapus jadwal.",
  NOTHING_TO_UPDATE: "Tidak ada data yang diubah.",
  TEACHER_NOT_FOUND: (keyword: string): string =>
    `Kode Guru "${keyword}" tidak ditemukan di cabang Anda!`,
  TEACHER_AMBIGUOUS: "Nama guru cocok dengan lebih dari satu pengajar. Gunakan Kode Guru.",
  TEACHER_WITHOUT_CODE: "Pengajar ini belum memiliki Kode Pengajar.",
  TEACHER_BRANCH_MISMATCH: "Pengajar pengganti harus dari cabang yang sama dengan jadwal.",
  CLASS_OVERLAP: "Jadwal bentrok dengan jadwal kelas yang sama pada jam tersebut.",
  INVALID_TIME_RANGE: "Jam selesai harus setelah jam mulai.",
  HAS_ATTENDANCE_EDIT: (count: number): string =>
    `Jadwal ini sudah memiliki ${count} catatan absensi, sehingga tanggal, mata pelajaran, dan kelas tidak dapat diubah.`,
  HAS_ATTENDANCE_DELETE: (count: number): string =>
    `Jadwal ini sudah memiliki ${count} catatan absensi dan tidak dapat dihapus.`,
  JOURNAL_LOADED: "Detail jurnal dimuat.",
  JOURNAL_LOAD_FAILED: "Gagal mengambil detail jurnal.",
  JOURNAL_SAVED: "Jurnal Kelas & Absensi Siswa Berhasil Disimpan.",
  JOURNAL_FUTURE: "Jurnal belum bisa diisi sebelum hari kelas.",
  JOURNAL_INVALID_TIME: "Jam jadwal tidak valid. Perbaiki data jadwal terlebih dahulu.",
  JOURNAL_SKIPPED: (count: number): string => ` (${count} entri dilewati)`,
} as const;

export const JOURNAL_SKIP_MESSAGE = {
  NOT_IN_CLASS: "Siswa tidak terdaftar aktif di kelas ini.",
  DUPLICATE_ENTRY: "Entri ganda untuk siswa yang sama.",
  UNKNOWN_SESSION: "Sesi tidak termasuk jadwal ini.",
  STATUS_LOCKED: "Status tidak diubah karena sesi sedang berjalan atau sudah memberi EXP.",
} satisfies Record<JournalSkipReason, string>;