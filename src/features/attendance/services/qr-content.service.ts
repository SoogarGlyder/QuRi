import { BARCODE_PREFIX } from "@/features/attendance/constants/attendance.const";

/** Level H menampung sekitar 1.200 karakter; 120 cukup untuk absensi dan tetap mudah dipindai. */
export const MAX_QR_LENGTH = 120;

export type QrType = "consultation" | "class" | "staff" | "unknown";

export interface QrClassification {
  readonly type: QrType;
  /** `true` bila teks ini AMAN DICETAK: scanner akan menerimanya persis seperti tertulis. */
  readonly valid: boolean;
  readonly label: string;
}

/**
 * Teks yang HARUS dikodekan ke gambar QR. Scanner membandingkan teks persis, jadi generator
 * mengodekan nilai ini, bukan masukan mentah.
 */
export function normalizeQrText(text: string | null | undefined): string {
  return (text ?? "").trim().toUpperCase();
}

export function classifyQrContent(text: string | null | undefined): QrClassification {
  const content = normalizeQrText(text);

  if (content.length > MAX_QR_LENGTH) {
    return { type: "unknown", valid: false, label: `Teks terlalu panjang (maksimal ${MAX_QR_LENGTH} karakter)` };
  }
  if (content === BARCODE_PREFIX.CONSULTATION) {
    return { type: "consultation", valid: true, label: "QR Konsul Bebas — dikenali scanner siswa" };
  }
  if (content === BARCODE_PREFIX.ADMIN) {
    return { type: "staff", valid: true, label: "QR Absen Staf/Pengajar — dikenali scanner pengajar" };
  }
  if (content.startsWith(BARCODE_PREFIX.CLASS)) {
    return {
      type: "class",
      valid: false,
      label: "QR Kelas tidak bisa dicetak — kode kelas dibuat otomatis dan berganti tiap 60 detik (tampilkan dari layar)",
    };
  }

  return { type: "unknown", valid: false, label: "Format tidak dikenali scanner — kode ini akan ditolak saat dipindai" };
}