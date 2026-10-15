import { createLogger } from "@/core/observability/logger";
import {
  SESSION_SLOT,
  isSessionNumber,
  type SessionTime,
} from "@/features/schedule/constants/schedule-slot.const";
import { SCHEDULE_LIMIT } from "@/features/schedule/constants/schedule-limit.const";
import { JAKARTA_TIME } from "@/shared/constants/time.const";
import {
  addDaysToDateKey,
  getWeekdayOfDateKey,
  isDateKey,
} from "@/shared/utils/date-key.util";
import { timeUtil, type DateInput } from "@/shared/utils/time.util";

const logger = createLogger("schedule-calendar.service");

const SUNDAY = 0;
const SATURDAY = 6;
const NOON = "12:00";

const dayNameFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: JAKARTA_TIME.TIMEZONE,
  weekday: "long",
});
const displayDateFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: JAKARTA_TIME.TIMEZONE,
  day: "numeric",
  month: "short",
});

export interface AcademicCalendar {
  readonly fullDate: string;
  readonly dayName: string;
  readonly displayDate: string;
  readonly isSaturday: boolean;
  readonly isToday: boolean;
}

/** Jam sesi menurut hari (Sabtu punya jam sendiri). `null` bila nomor sesi atau tanggal tidak valid. */
export function getSessionTime(
  sessionNumber: number | string,
  inputDate: DateInput,
): SessionTime | null {
  const dateKey = timeUtil.getJakartaDateString(inputDate);
  if (dateKey === "") return null;

  const parsedNumber =
    typeof sessionNumber === "string" ? Number.parseInt(sessionNumber, 10) : sessionNumber;
  if (!isSessionNumber(parsedNumber)) return null;

  const slots =
    getWeekdayOfDateKey(dateKey) === SATURDAY ? SESSION_SLOT.SATURDAY : SESSION_SLOT.WEEKDAY;

  return slots[parsedNumber];
}

function buildCalendarDay(fullDate: string, todayKey: string): AcademicCalendar {
  // Tengah hari Jakarta: aman dari pergeseran tanggal akibat zona waktu.
  const noon = timeUtil.buildJakartaDateTime(fullDate, NOON) ?? new Date(NaN);

  return {
    fullDate,
    dayName: dayNameFormatter.format(noon),
    displayDate: displayDateFormatter.format(noon),
    isSaturday: getWeekdayOfDateKey(fullDate) === SATURDAY,
    isToday: fullDate === todayKey,
  };
}

/**
 * Daftar hari kalender sepanjang `daysCount` hari kalender dari `startMondayDate`; hari Minggu
 * dilewati tetapi tetap dihitung dalam rentang (14 hari dari Senin = 12 hari tampil).
 */
export function generateAcademicCalendar(
  startMondayDate: string,
  daysCount: number = 14,
  now: Date = new Date(),
): readonly AcademicCalendar[] {
  if (!isDateKey(startMondayDate)) {
    logger.warn("startMondayDate must be a real YYYY-MM-DD date.", { startMondayDate });
    return [];
  }

  const todayKey = timeUtil.getJakartaDateString(now);
  const limit = Number.isFinite(daysCount)
    ? Math.min(Math.max(0, Math.floor(daysCount)), SCHEDULE_LIMIT.MAX_CALENDAR_DAYS)
    : 0;

  const days = Array.from({ length: limit }, (_, offset) =>
    addDaysToDateKey(startMondayDate, offset),
  )
    .filter((dateKey) => getWeekdayOfDateKey(dateKey) !== SUNDAY)
    .map((dateKey) => buildCalendarDay(dateKey, todayKey));

  return Object.freeze(days);
}