export const USER_MESSAGE = {
  INVALID_INPUT: "Data yang dikirim tidak valid. Periksa kembali isian Anda.",
  STUDENT_CREATED: "Siswa berhasil didaftarkan!",
  TEACHER_CREATED: "Pengajar berhasil didaftarkan!",
  DUPLICATE_STUDENT: "Username atau Nomor Peserta sudah digunakan!",
  DUPLICATE_TEACHER: "Username, Nomor Peserta, atau Kode Pengajar sudah digunakan.",
  BRANCH_MISMATCH: "Nomor Peserta tidak sesuai dengan cabang Anda.",
  UNKNOWN_BRANCH_PREFIX: "Awalan Nomor Peserta tidak dikenali sebagai kode cabang.",
  BULK_EMPTY: "Tidak ada data untuk diproses.",
  BULK_CONFLICT: "Sebagian data bentrok saat disimpan. Muat ulang daftar siswa, lalu unggah ulang baris yang belum tampil (duplikat otomatis dilewati).",
  DUPLICATE_IN_FILE: "Duplikat di dalam file.",
  ALREADY_REGISTERED: "Username atau Nomor Peserta sudah terdaftar.",
} as const;