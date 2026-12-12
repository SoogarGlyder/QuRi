// learning/utils/utbk.util.ts
const MS_PER_DAY = 86_400_000;
const UTBK_CANDIDATE_CLASSES: ReadonlySet<string> = new Set(["12A-1", "12A-2", "Alumni"]);

/** Dari daftar kelas, bukan tebakan dari teks ("12" bisa muncul di nama lain). */
export function isUtbkCandidate(studentClass: string | null): boolean {
  return studentClass !== null && UTBK_CANDIDATE_CLASSES.has(studentClass);
}

/** Hari menuju acara, atau null bila acaranya sudah lewat atau tanggalnya tidak valid. */
export function daysUntilEvent(eventIso: string, now: Date): number | null {
  const difference = Date.parse(eventIso) - now.getTime();

  return Number.isNaN(difference) || difference <= 0 ? null : Math.ceil(difference / MS_PER_DAY);
}