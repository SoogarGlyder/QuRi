// shared/utils/history-search.util.ts
/** "mtk, bab 1" → ["mtk", "bab 1"]. */
export function parseKeywords(query: string): readonly string[] {
  return query.toLowerCase().split(",").map((keyword) => keyword.trim()).filter((keyword) => keyword !== "");
}

/** Semua kata kunci harus ditemukan di salah satu kolom (AND antar kata kunci, OR antar kolom). */
export function matchesKeywords(fields: readonly (string | null | undefined)[], keywords: readonly string[]): boolean {
  if (keywords.length === 0) return true;

  const haystack = fields.map((field) => (field ?? "").toLowerCase());

  return keywords.every((keyword) => haystack.some((field) => field.includes(keyword)));
}