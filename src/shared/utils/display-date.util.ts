// shared/utils/display-date.util.ts
const TIME_ZONE = "Asia/Jakarta";
const PLACEHOLDER = "-";
const MS_PER_MINUTE = 60_000;
const MINUTES_PER_HOUR = 60;

const fullDate = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: TIME_ZONE });
const monthYear = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: TIME_ZONE });
const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: TIME_ZONE });

type DateInput = string | Date | null | undefined;

function toDate(value: DateInput): Date | null {
  if (value === null || value === undefined) return null;

  const date = value instanceof Date ? value : new Date(value);

  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatFullDate(value: DateInput): string {
  const date = toDate(value);

  return date === null ? PLACEHOLDER : fullDate.format(date);
}

export function formatMonthYear(value: DateInput): string {
  const date = toDate(value);

  return date === null ? PLACEHOLDER : monthYear.format(date);
}

export function formatClock(value: DateInput): string {
  const date = toDate(value);

  return date === null ? PLACEHOLDER : clock.format(date);
}

/** "2j 5m". */
export function formatMinutes(totalMinutes: number): string {
  const safe = Math.max(0, Math.floor(totalMinutes));

  return `${Math.floor(safe / MINUTES_PER_HOUR)}j ${safe % MINUTES_PER_HOUR}m`;
}

/** Menit penuh antara dua waktu (dibulatkan ke bawah, tidak pernah negatif). */
export function minutesBetween(start: DateInput, end: DateInput): number {
  const from = toDate(start);
  const to = toDate(end);

  return from === null || to === null ? 0 : Math.max(0, Math.floor((to.getTime() - from.getTime()) / MS_PER_MINUTE));
}