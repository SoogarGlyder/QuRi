// attendance/utils/scan-kind.util.ts
import { BARCODE_PREFIX } from "@/features/attendance/constants/attendance.const";

export type ScanKind = "class" | "consultation" | "staff" | "unknown";

/**
 * Klien hanya menentukan JENIS kode untuk memilih alur. Keabsahan kode kelas (token berputar bertanda tangan)
 * ditentukan server, jadi tidak ada validasi format yang diulang di sini.
 */
export function detectScanKind(text: string): ScanKind {
  const content = text.trim();

  if (content === BARCODE_PREFIX.CONSULTATION) return "consultation";
  if (content === BARCODE_PREFIX.ADMIN) return "staff";
  if (content.startsWith(BARCODE_PREFIX.CLASS)) return "class";

  return "unknown";
}