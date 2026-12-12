// shared/utils/photo-url.util.ts
import { MEDIA_CONFIG } from "@/shared/constants/media.const";

/** Pertahanan berlapis di sisi tampilan: data lama bisa menyimpan foto dari host mana pun. Hanya penyimpanan resmi yang dirender. */
export function isTrustedPhotoUrl(value: string): boolean {
  try {
    const url = new URL(value);

    return url.protocol === "https:" && url.hostname === MEDIA_CONFIG.OFFICIAL_DOMAIN && url.username === "";
  } catch {
    return false;
  }
}