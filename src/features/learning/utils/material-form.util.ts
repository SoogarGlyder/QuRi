// features/learning/utils/material-form.util.ts
import { CLASS_OPTIONS } from "@/features/learning/constants/academic.const";
import {
  MATERIAL_TARGET_TYPE,
  MATERIAL_TYPE,
  type MaterialTargetType,
  type MaterialType,
} from "@/features/learning/constants/learning-material.const";

/** State form (string agar cocok dengan elemen input dan select). */
export interface MaterialForm {
  readonly title: string;
  readonly url: string;
  readonly materialType: MaterialType;
  readonly targetType: MaterialTargetType;
  /** Nama kelas (KELAS) atau `_id` siswa (SISWA). */
  readonly target: string;
  readonly isActive: boolean;
}

export const INITIAL_MATERIAL_FORM: MaterialForm = Object.freeze({
  title: "",
  url: "",
  materialType: MATERIAL_TYPE.LINK,
  targetType: MATERIAL_TARGET_TYPE.CLASS,
  target: CLASS_OPTIONS[0] ?? "",
  isActive: true,
});

/**
 * Tautan Drive "view" tidak bisa disematkan, jadi diubah ke "preview". Hanya host drive.google.com.
 * Masukan yang bukan URL dikembalikan apa adanya (server yang menolaknya).
 */
export function normalizeMaterialUrl(url: string): string {
  const raw = url.trim();

  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "https:" && parsed.hostname === "drive.google.com" && /\/view$/.test(parsed.pathname)) {
      parsed.pathname = parsed.pathname.replace(/\/view$/, "/preview");
      parsed.search = "";
      return parsed.toString();
    }
  } catch {
    // Bukan URL yang valid: biarkan server menolaknya.
  }

  return raw;
}

/** Bentuk `target` yang diminta server: KELAS → nama kelas, SISWA → daftar id. */
export function formatTargetPayload(targetType: MaterialTargetType, target: string): string | readonly string[] {
  return targetType === MATERIAL_TARGET_TYPE.STUDENT ? [target] : target;
}

/**
 * Nilai `target` di database menjadi satu nilai form. Mengembalikan `null` bila materi ditujukan ke BEBERAPA
 * siswa: form hanya mendukung satu siswa, jadi mengeditnya akan memangkas daftar. Pemanggil harus menolak
 * pengeditan. Data lama (SISWA dengan teks username) menghasilkan "".
 */
export function targetToFormValue(targetType: MaterialTargetType, target: string | readonly string[]): string | null {
  if (targetType === MATERIAL_TARGET_TYPE.STUDENT) {
    if (typeof target === "string") return "";
    if (target.length > 1) return null;

    return target[0] ?? "";
  }

  return typeof target === "string" ? target : "";
}

/**
 * Untuk `href` saat MENAMPILKAN: hanya http(s), karena data lama bisa memuat `javascript:`.
 * Aturan MENULIS lebih ketat (hanya https, di learning-material.schema).
 */
export function isSafeUrl(url: string): boolean {
  try {
    const { protocol } = new URL(url);

    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}