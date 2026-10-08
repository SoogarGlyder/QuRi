/**
 * @fileoverview Validator murni yang aman dipakai di Client Component maupun Server Action
 * (shared kernel, tanpa dependensi ke fitur).
 *
 * Validasi domain (username, nomor HP, password) ada di schema Zod milik fiturnya.
 * Untuk input Server Action, gunakan Zod; helper di sini untuk kebutuhan kecil dan umum.
 */

const OBJECT_ID_PATTERN = /^[a-f\d]{24}$/i;
const REGEX_SPECIAL_CHARACTERS = /[.*+?^${}()|[\]\\]/g;
const WEB_PROTOCOLS: readonly string[] = ["http:", "https:"];
const HTTPS_PROTOCOL = "https:";

export interface StorageUrlPolicy {
  readonly allowedHosts: readonly string[];
  /**
   * Awalan path wajib, mis. "/<nama-cloud>/". Tanpa ini, URL dari akun Cloudinary
   * mana pun pada host yang sama ikut lolos.
   */
  readonly requiredPathPrefix?: string;
}

/** Menerima null/undefined karena payload runtime tidak dijamin mengikuti tipe. */
export function trimInput(value: string | null | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

export function escapeRegex(value: string | null | undefined): string {
  return typeof value === "string"
    ? value.replace(REGEX_SPECIAL_CHARACTERS, "\\$&")
    : "";
}

/** Tanpa trim: yang divalidasi harus persis nilai yang nanti dipakai di query. */
export function isValidObjectId(value: string | null | undefined): boolean {
  return typeof value === "string" && OBJECT_ID_PATTERN.test(value);
}

function parseUrl(value: string | null | undefined): URL | null {
  if (typeof value !== "string" || value !== value.trim()) return null;

  try {
    return new URL(value);
  } catch {
    return null;
  }
}

export function isWebUrl(value: string | null | undefined): boolean {
  const url = parseUrl(value);

  return url !== null && WEB_PROTOCOLS.includes(url.protocol);
}

export function isAllowedStorageUrl(
  value: string | null | undefined,
  { allowedHosts, requiredPathPrefix }: StorageUrlPolicy,
): boolean {
  const url = parseUrl(value);
  if (url === null || url.protocol !== HTTPS_PROTOCOL) return false;

  const isHostAllowed = allowedHosts.some(
    (host) => url.hostname === host || url.hostname.endsWith(`.${host}`),
  );
  if (!isHostAllowed) return false;

  return requiredPathPrefix === undefined || url.pathname.startsWith(requiredPathPrefix);
}

/**
 * @deprecated Gunakan named export di atas. Dihapus setelah semua action dimigrasi.
 * `isValidUsername`, `isValidPassword`, `isValidPhone`, dan `cleanVirtualData`
 * sengaja tidak disertakan: compiler akan menunjukkan setiap pemanggilnya.
 */
export const validationUtil = {
  trimInput,
  escapeRegex,
  isValidObjectId,
  isValidUrl: isWebUrl,
  isValidStorageUrl: (
    url: string | null | undefined,
    allowedHosts: readonly string[],
  ): boolean => isAllowedStorageUrl(url, { allowedHosts }),
} as const;