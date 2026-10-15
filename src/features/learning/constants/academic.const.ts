import { JAKARTA_TIME } from "@/shared/constants/time.const";

export const ACADEMIC_PERIOD = {
  ID: "Tahun Ajaran 2026/2027",
  START: "2026-06-29",
  END: "2027-06-28",
  TIMEZONE: JAKARTA_TIME.TIMEZONE,
  UTC_OFFSET: JAKARTA_TIME.UTC_OFFSET_HOURS,
  ISO_OFFSET: JAKARTA_TIME.ISO_OFFSET,
} as const;