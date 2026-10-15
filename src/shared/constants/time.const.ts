/** Token format gaya dayjs/moment. */
export const TIME_FORMAT = {
  DATE: "YYYY-MM-DD",
  TIME: "HH:mm",
  FULL: "DD MMM YYYY, HH:mm",
} as const;

/** Satu-satunya sumber zona waktu aplikasi. */
export const JAKARTA_TIME = {
  TIMEZONE: "Asia/Jakarta",
  ISO_OFFSET: "+07:00",
  UTC_OFFSET_HOURS: 7,
} as const;

/** Jam 24 jam "HH:mm". Tanpa flag /g agar `.test()` tidak menyimpan state. */
export const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;