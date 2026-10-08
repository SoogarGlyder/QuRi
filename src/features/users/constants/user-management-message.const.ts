export const USER_MANAGEMENT_MESSAGE = {
  INVALID_ID: "ID akun tidak valid.",
  NOTHING_TO_UPDATE: "Tidak ada data yang diubah.",

  STUDENT_CREATED: "Akun siswa baru berhasil ditambahkan!",
  STUDENT_UPDATED: "Data siswa berhasil diperbarui.",
  STUDENT_NOT_FOUND: "Siswa tidak ditemukan.",
  STUDENT_DELETED: "Akun dan riwayat belajar siswa dihapus.",
  STUDENT_DELETED_PARTIALLY: "Akun siswa dihapus, tetapi sebagian riwayat belajarnya belum terhapus. Hubungi pengembang.",

  TEACHER_CREATED: "Akun pengajar baru ditambahkan!",
  TEACHER_UPDATED: "Data pengajar diperbarui.",
  TEACHER_NOT_FOUND: "Pengajar tidak ditemukan.",
  TEACHER_DELETED: "Akun pengajar berhasil dihapus.",
  TEACHERS_LOADED: "Data pengajar dimuat.",
  TEACHERS_LOAD_FAILED: "Gagal memuat data pengajar.",
  TEACHER_BULK_CONFLICT: "Sebagian data bentrok saat disimpan. Muat ulang daftar pengajar, lalu unggah ulang baris yang belum tampil (duplikat otomatis dilewati).",
  TEACHER_ALREADY_REGISTERED: "Username, Kode Pengajar, atau Nomor Peserta sudah terdaftar.",
  BULK_FAILED: "Gagal melakukan upload massal.",

  ADMIN_CREATED: "Admin ditambahkan!",
  ADMIN_UPDATED: "Admin diperbarui!",
  ADMIN_NOT_FOUND: "Admin tidak ditemukan.",
  ADMIN_DELETED: "Akses admin berhasil dicabut.",
  ADMINS_LOADED: "Data admin ditarik.",
  ADMINS_LOAD_FAILED: "Gagal tarik data admin.",

  DUPLICATE_USERNAME: "Username sudah dipakai!",
  DUPLICATE_TEACHER_CODE: "Kode Pengajar sudah dipakai!",
  DUPLICATE_ACCOUNT: "Data akun bentrok dengan akun yang sudah ada.",

  SELF_DEACTIVATION: "Anda tidak dapat menonaktifkan akun Anda sendiri.",
  SELF_DELETION: "Anda tidak dapat menghapus akun Anda sendiri.",
  ACADEMIC_STAFF_RANK_RESTRICTED: "Hanya Administrator yang dapat memberikan atau mencabut jabatan Staff Akademik.",

  DELETE_FAILED: "Gagal menghapus akun.",
} as const;