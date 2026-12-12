// auth/constants/profile-ui-message.const.ts
export const PROFILE_UI_MESSAGE = {
  NAME_REQUIRED: "Nama tidak boleh kosong!",
  SAVING: "Menyimpan perubahan...",
  NETWORK: "Gagal menghubungi server. Periksa koneksi.",
  CURRENT_REQUIRED: "Kata sandi saat ini wajib diisi.",
  PASSWORD_TOO_SHORT: (min: number): string => `Kata sandi baru minimal ${min} karakter.`,
  PASSWORD_TOO_LONG: "Kata sandi baru terlalu panjang.",
  PASSWORD_UNCHANGED: "Kata sandi baru harus berbeda dari yang sekarang.",
  PASSWORD_MISMATCH: "Konfirmasi kata sandi tidak sama.",
} as const;