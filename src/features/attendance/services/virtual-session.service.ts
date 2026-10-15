import { VIRTUAL_SESSION } from "@/features/attendance/constants/attendance.const";

const ID_KEY = "_id";

export function buildVirtualSessionId(scheduleId: string, studentId: string): string {
  return `${VIRTUAL_SESSION.ID_PREFIX}${scheduleId}_${studentId}`;
}

export function isVirtualSessionId(value: unknown): boolean {
  return typeof value === "string" && value.startsWith(VIRTUAL_SESSION.ID_PREFIX);
}

/**
 * Membuang penanda baris virtual sebelum data disimpan: flag `isVirtual` dan `_id` palsu
 * berawalan "virtual_". `_id` asli (ObjectId) dibiarkan.
 */
export function removeVirtualMarkers<T extends Record<string, unknown>>(
  data: T,
): Partial<T> {
  const keptEntries = Object.entries(data).filter(
    ([key, value]) =>
      key !== VIRTUAL_SESSION.FLAG_KEY &&
      !(key === ID_KEY && isVirtualSessionId(value)),
  );

  return Object.fromEntries(keptEntries) as Partial<T>;
}