export type BatchRejection =
  | "teacher_not_found"
  | "teacher_ambiguous"
  | "teacher_without_code"
  | "overlap_in_batch"
  | "class_overlap";

export const SCHEDULE_BATCH_REJECTION_MESSAGE = {
  teacher_not_found: "kode guru tidak ditemukan di cabang Anda.",
  teacher_ambiguous: "kode guru cocok dengan lebih dari satu pengajar.",
  teacher_without_code: "pengajar ini belum punya kode pengajar.",
  overlap_in_batch: "jamnya bentrok dengan draf lain untuk kelas yang sama.",
  class_overlap: "jamnya bentrok dengan jadwal kelas yang sudah ada.",
} as const satisfies Record<BatchRejection, string>;

export const SCHEDULE_BATCH_MESSAGE = {
  EMPTY: "Tidak ada jadwal untuk disimpan.",
  FAILED: "Gagal menyimpan jadwal.",
  TOO_MANY: (max: number): string => `Maksimal ${max} jadwal per penyimpanan.`,
} as const;