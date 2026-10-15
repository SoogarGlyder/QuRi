/**
 * @fileoverview Aritmetika kunci tanggal "YYYY-MM-DD" tanpa bergantung zona waktu server.
 * Kunci diperlakukan sebagai tanggal kalender murni (dihitung di UTC), sehingga hasilnya
 * sama di laptop (WIB) maupun server (UTC).
 */

const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATE_KEY_LENGTH = 10;
const MILLISECONDS_PER_DAY = 86_400_000;

function formatUtcDateKey(utcMilliseconds: number): string {
  return new Date(utcMilliseconds).toISOString().slice(0, DATE_KEY_LENGTH);
}

function toUtcMilliseconds(dateKey: string): number {
  const match = DATE_KEY_PATTERN.exec(dateKey);
  const utcMilliseconds =
    match === null
      ? Number.NaN
      : Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));

  // Round-trip menolak tanggal yang "meluap", mis. 2026-02-31.
  if (Number.isNaN(utcMilliseconds) || formatUtcDateKey(utcMilliseconds) !== dateKey) {
    throw new RangeError(`Invalid date key: ${dateKey}`);
  }

  return utcMilliseconds;
}

export function addDaysToDateKey(dateKey: string, dayOffset: number): string {
  return formatUtcDateKey(toUtcMilliseconds(dateKey) + dayOffset * MILLISECONDS_PER_DAY);
}

/** 0 = Minggu ... 6 = Sabtu, dihitung dari kalender kunci tanggal itu sendiri. */
export function getWeekdayOfDateKey(dateKey: string): number {
  return new Date(toUtcMilliseconds(dateKey)).getUTCDay();
}

export function isDateKey(value: string): boolean {
  try {
    toUtcMilliseconds(value);
    return true;
  } catch {
    return false;
  }
}