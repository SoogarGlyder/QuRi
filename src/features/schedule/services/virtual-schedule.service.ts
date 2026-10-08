const VIRTUAL_ID_PREFIX = "virtual_";
const VIRTUAL_FLAG_KEY = "isVirtual";
const ID_KEY = "_id";

/**
 * Membuang penanda entri jadwal virtual sebelum disimpan: flag `isVirtual`
 * dan `_id` palsu berawalan "virtual_". `_id` asli (ObjectId) dibiarkan.
 */
export function removeVirtualMarkers<T extends Record<string, unknown>>(
  data: T,
): Partial<T> {
  const cleanedEntries = Object.entries(data).filter(([key, value]) => {
    if (key === VIRTUAL_FLAG_KEY) return false;

    const isVirtualId =
      key === ID_KEY && typeof value === "string" && value.startsWith(VIRTUAL_ID_PREFIX);

    return !isVirtualId;
  });

  return Object.fromEntries(cleanedEntries) as Partial<T>;
}