// attendance/constants/scan-ui-message.const.ts
export const SCAN_UI_MESSAGE = {
  NOT_CLASS_QR: "Ups! Ini bukan barcode Kelas.",
  NOT_CONSULTATION_QR: "Ups! Arahkan ke barcode Konsul.",
  PICK_SUBJECT: "Oops! Silakan pilih mapel terlebih dahulu.",
  PICK_TEACHER: "Oops! Silakan pilih guru pendamping terlebih dahulu.",
  LOCATING: "Mengambil lokasi...",
  SENDING: "Mengirim data ke pusat...",
  NETWORK_ERROR: "Gagal menghubungi server. Periksa koneksi.",
  TEACHERS_FAILED: "Daftar guru gagal dimuat. Pindah tab lalu kembali untuk mencoba lagi.",
  LOCATION_DENIED: "Izin lokasi ditolak. Aktifkan izin lokasi di pengaturan browser.",
  LOCATION_UNAVAILABLE: "Lokasi tidak tersedia. Pastikan GPS menyala.",
  LOCATION_TIMEOUT: "Lokasi terlalu lama didapat. Coba pindah ke tempat terbuka.",
  LOCATION_UNSUPPORTED: "Browser ini tidak mendukung lokasi.",
} as const;