/**
 * @fileoverview Pure utility for managing, formatting, and calculating time.
 * Immutability First; functions never mutate the original Date objects.
 * Completely isolated from business domain (Shared Kernel).
 */

import { JAKARTA_TIME, TIME_PATTERN } from "@/shared/constants/time.const";
import { isDateKey } from "@/shared/utils/date-key.util";

const TIMEZONE = JAKARTA_TIME.TIMEZONE;
const ISO_OFFSET = JAKARTA_TIME.ISO_OFFSET;

const partsFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: TIMEZONE,
  year: "numeric",
  month: "numeric",
  day: "numeric",
});

const caFormatter = new Intl.DateTimeFormat("en-CA", { timeZone: TIMEZONE });

const idFullFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: TIMEZONE,
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

const idReportFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: TIMEZONE,
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});

const idTimeFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: TIMEZONE,
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const idMonthYearFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: TIMEZONE,
  month: "long",
  year: "numeric",
});

const hourFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: TIMEZONE,
  hour: "2-digit",
  hourCycle: "h23",
});

export type DateInput = Date | string | number;

export interface DateRange {
  readonly start: Date;
  readonly end: Date;
}

const isValidDate = (d: unknown): d is Date => d instanceof Date && !isNaN(d.getTime());

const buildSafeYMD = (year: number, monthIndex: number, day: number): string => {
  const temp = new Date(Date.UTC(year, monthIndex, day));
  const y    = temp.getUTCFullYear();
  const m    = String(temp.getUTCMonth() + 1).padStart(2, "0");
  const d    = String(temp.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const getJakartaDateParts = (
  dateInput: DateInput
): { year: number; month: number; date: number } | null => {
  const d = new Date(dateInput);
  if (!isValidDate(d)) return null;

  const parts = partsFormatter.formatToParts(d);

  const get = (type: string): number =>
    Number(parts.find((p) => p.type === type)?.value ?? NaN);

  const year = get("year");
  const month = get("month") - 1; 
  const date = get("day");

  if (Number.isNaN(year) || Number.isNaN(month) || Number.isNaN(date)) return null;

  return { year, month, date };
};

export const timeUtil = {
  getJakartaDateString: (dateInput: DateInput = new Date()): string => {
    const d = new Date(dateInput);
    if (!isValidDate(d)) return "";
    return caFormatter.format(d);
  },

  formatFullDateIndonesian: (dateInput: DateInput): string => {
    if (!dateInput) return "-";
    const d = new Date(dateInput);
    if (!isValidDate(d)) return "-";
    return idFullFormatter.format(d);
  },

  formatShortDateIndonesian: (dateInput: DateInput): string => {
    if (!dateInput) return "-";
    const d = new Date(dateInput);
    if (!isValidDate(d)) return "-";
    return idReportFormatter.format(d);
  },

  formatTimeIndonesian: (dateInput: DateInput): string => {
    if (!dateInput) return "--:--";
    const d = new Date(dateInput);
    if (!isValidDate(d)) return "--:--";
    return idTimeFormatter.format(d).replace(/\./g, ":");
  },

  formatMonthYearIndonesian: (dateInput: DateInput = new Date()): string => {
    const d = new Date(dateInput);
    if (!isValidDate(d)) return "";
    return idMonthYearFormatter.format(d);
  },

  calculateDurationMinutes: (startDate: DateInput, endDate: DateInput): number => {
    if (!startDate || !endDate) return 0;
    const d1 = new Date(startDate);
    const d2 = new Date(endDate);
    if (!isValidDate(d1) || !isValidDate(d2)) return 0;

    return Math.max(0, Math.floor((d2.getTime() - d1.getTime()) / 60_000));
  },

  /** Jam (0-23) menurut zona Jakarta, bukan zona server. NaN bila tanggal tidak valid. */
  getJakartaHour: (dateInput: DateInput): number => {
    const date = new Date(dateInput);
    return isValidDate(date) ? Number(hourFormatter.format(date)) : Number.NaN;
  },

  /** Menggabungkan kunci tanggal "YYYY-MM-DD" dan jam "HH:mm" (zona Jakarta); null bila salah satunya tidak valid. */
  buildJakartaDateTime: (dateKey: string, time: string): Date | null =>
    isDateKey(dateKey) && TIME_PATTERN.test(time)
      ? new Date(`${dateKey}T${time}:00.000${ISO_OFFSET}`)
      : null,

  /** Jam akhir yang tidak valid dianggap belum kedaluwarsa. Gunakan buildJakartaDateTime bila perlu membedakannya. */
  isScheduleExpired: (
    scheduleDate: DateInput,
    endTime: string,
    now: Date = new Date(),
  ): boolean => {
    const currentDate = timeUtil.getJakartaDateString(now);
    const targetDate = timeUtil.getJakartaDateString(scheduleDate);

    if (targetDate < currentDate) return true;
    if (targetDate > currentDate) return false;

    const expirationLimit = timeUtil.buildJakartaDateTime(targetDate, endTime);
    return expirationLimit !== null && now > expirationLimit;
  },

  getStandardMonthRange: (dateInput: DateInput = new Date()): DateRange => {
    const parts = getJakartaDateParts(dateInput);
    if (!parts) return { start: new Date(NaN), end: new Date(NaN) };

    const { year, month } = parts;
    const startYMD = buildSafeYMD(year, month, 1);
    const endYMD   = buildSafeYMD(year, month + 1, 0);

    return {
      start: new Date(`${startYMD}T00:00:00.000${ISO_OFFSET}`),
      end:   new Date(`${endYMD}T23:59:59.999${ISO_OFFSET}`),
    };
  },

  getCutoffMonthRange: (dateInput: DateInput = new Date()): DateRange => {
    const parts = getJakartaDateParts(dateInput);
    if (!parts) return { start: new Date(NaN), end: new Date(NaN) };

    const { year, month, date } = parts;

    const [startYMD, endYMD] =
      date >= 29
        ? [buildSafeYMD(year, month, 29),     buildSafeYMD(year, month + 1, 28)]
        : [buildSafeYMD(year, month - 1, 29), buildSafeYMD(year, month, 28)];

    return {
      start: new Date(`${startYMD}T00:00:00.000${ISO_OFFSET}`),
      end:   new Date(`${endYMD}T23:59:59.999${ISO_OFFSET}`),
    };
  },

  parseJakartaDate: (dateStr: string): Date => {
    return new Date(`${dateStr}T00:00:00${ISO_OFFSET}`);
  },

  /** Tengah bulan (pukul 12.00 Jakarta), tidak bergantung zona waktu server. */
  getMonthMidpoint: (month: number, year: number): Date =>
    new Date(`${buildSafeYMD(year, month - 1, 15)}T12:00:00.000${ISO_OFFSET}`),

  getDayRange: (dateInput: DateInput): DateRange => {
    const dateString = timeUtil.getJakartaDateString(dateInput);
    if (!dateString) return { start: new Date(NaN), end: new Date(NaN) };
    
    return {
      start: new Date(`${dateString}T00:00:00.000${ISO_OFFSET}`),
      end:   new Date(`${dateString}T23:59:59.999${ISO_OFFSET}`),
    };
  },

  /** Awal hari `startKey` sampai akhir hari `endKey` ("YYYY-MM-DD", zona Jakarta). */
  getDateKeyRange: (startKey: string, endKey: string): DateRange => ({
    start: timeUtil.getDayRange(startKey).start,
    end: timeUtil.getDayRange(endKey).end,
  }),
} as const;