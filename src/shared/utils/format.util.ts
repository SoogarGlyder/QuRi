/**
 * @fileoverview Fungsi format murni yang aman dipakai di klien maupun server.
 * ID acak ada di participant-id.service (server). Status error dibaca dari `response.ok`.
 */

import { SYSTEM_LABEL } from "@/shared/constants/ui.const";

const DEFAULT_PAGE_SIZE = 10;
const NOTES_PATTERN = /\(([^)]+)\)/;

export interface PaginatedResult<T> {
  readonly totalPages: number;
  readonly paginatedData: readonly T[];
}

export function capitalizeFirstLetter(text: string | null | undefined): string {
  if (typeof text !== "string" || text === "") return SYSTEM_LABEL.EMPTY_DATA;

  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function paginateData<T>(
  items: readonly T[],
  currentPage: number = 1,
  itemsPerPage: number = DEFAULT_PAGE_SIZE,
): PaginatedResult<T> {
  if (items.length === 0) return { totalPages: 0, paginatedData: [] };

  const pageSize =
    Number.isFinite(itemsPerPage) && itemsPerPage >= 1
      ? Math.floor(itemsPerPage)
      : DEFAULT_PAGE_SIZE;
  const totalPages = Math.ceil(items.length / pageSize);
  const requestedPage = Number.isFinite(currentPage) ? Math.floor(currentPage) : 1;
  const safePage = Math.min(Math.max(1, requestedPage), totalPages);
  const startIndex = (safePage - 1) * pageSize;

  return { totalPages, paginatedData: items.slice(startIndex, startIndex + pageSize) };
}

/** Mengambil isi tanda kurung pertama: "Izin (Sakit)" → "Sakit". */
export function extractNotes(statusText: string | null | undefined): string {
  if (typeof statusText !== "string") return "";

  return NOTES_PATTERN.exec(statusText)?.[1]?.trim() ?? "";
}

export function removePrefix(
  rawCode: string | null | undefined,
  prefix: string,
): string {
  if (typeof rawCode !== "string") return "";

  const cleanCode = rawCode.trim();

  return prefix !== "" && cleanCode.startsWith(prefix)
    ? cleanCode.slice(prefix.length)
    : cleanCode;
}

/**
 * @deprecated Menebak error dari isi teks itu keliru (pesan sukses berisi "!" atau "-"
 * ikut terdeteksi error). Gunakan `response.ok`. Dihapus setelah semua pemakai dimigrasi.
 */
function isErrorMessage(message: string | null | undefined): boolean {
  if (typeof message !== "string" || message === "") return false;

  const lowerCaseMessage = message.toLowerCase();

  return (
    message.includes("!") ||
    message.includes("-") ||
    lowerCaseMessage.includes("gagal") ||
    lowerCaseMessage.includes("ditolak") ||
    lowerCaseMessage.includes("tidak valid") ||
    lowerCaseMessage.includes("kedaluwarsa")
  );
}

/** @deprecated Gunakan named export di atas. `generateRandomSuffix` sengaja dihapus (lihat participant-id.service). */
export const formatUtil = {
  capitalizeFirstLetter,
  paginateData,
  extractNotes,
  removePrefix,
  isErrorMessage,
} as const;