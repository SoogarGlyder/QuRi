/**
 * @fileoverview Academic calendars, schedules, and learning material constants.
 */

import { JAKARTA_TIME } from "@/shared/constants/time.const";

export const ACADEMIC_PERIOD = {
  ID: "Tahun Ajaran 2026/2027",
  START: "2026-06-29",
  END: "2027-06-28",
  TIMEZONE: JAKARTA_TIME.TIMEZONE,
  UTC_OFFSET: JAKARTA_TIME.UTC_OFFSET_HOURS,
  ISO_OFFSET: JAKARTA_TIME.ISO_OFFSET,
} as const;

export const IMPORTANT_EVENTS = {
  UTBK_DATE: "2026-04-21T00:00:00+07:00",
  HOLIDAYS: [
    "2026-08-17", "2026-09-05", "2026-12-25",
    "2027-01-01", "2027-01-27", "2027-02-17", "2027-03-20",
    "2027-03-31", "2027-04-01", "2027-04-03", "2027-05-01",
    "2027-05-14", "2027-05-22", "2027-06-01", "2027-06-27",
  ],
} as const;

export const CLASS_LIST = [
  { id: "7-1", name: "7-1", defaultSession: 1 },
  { id: "7-2", name: "7-2", defaultSession: 1 },
  { id: "8-1", name: "8-1", defaultSession: 1 },
  { id: "8-2", name: "8-2", defaultSession: 1 },
  { id: "9-1", name: "9-1", defaultSession: 1 },
  { id: "9-2", name: "9-2", defaultSession: 1 },
  { id: "10-1", name: "10-1", defaultSession: 2 },
  { id: "10-2", name: "10-2", defaultSession: 2 },
  { id: "11A-1", name: "11A-1", defaultSession: 2 },
  { id: "11A-2", name: "11A-2", defaultSession: 2 },
  { id: "11S-1", name: "11S-1", defaultSession: 2 },
  { id: "11S-2", name: "11S-2", defaultSession: 2 },
  { id: "12A-1", name: "12A-1", defaultSession: 3 },
  { id: "12A-2", name: "12A-2", defaultSession: 3 },
  { id: "ALUMNI", name: "Alumni", defaultSession: 3 },
  { id: "OSN-MAT", name: "OSN MAT", defaultSession: 1 },
  { id: "OSN-IPA", name: "OSN IPA", defaultSession: 1 },
  { id: "OSN-IPS", name: "OSN IPS", defaultSession: 1 },
] as const;

export const CLASS_OPTIONS = [
  "7-1", "7-2", "8-1", "8-2", "9-1", "9-2",
  "10-1", "10-2", "11A-1", "11A-2", "11S-1", "11S-2",
  "12A-1", "12A-2", "Alumni", "OSN MAT", "OSN IPA", "OSN IPS"
] as const;

export const SUBJECT_OPTIONS = [
  "Matematika", "IPA", "Fisika", "Kimia", "Biologi",
  "IPS", "Ekonomi", "Geografi", "Sosiologi", "Sejarah",
  "Bahasa Indonesia", "Bahasa Inggris",
  "Penalaran Umum (PU)", "Pemahaman Bacaan dan Menulis (PBM)",
  "Pengetahuan dan Pemahaman Umum (PPU)", "Pengetahuan Kuantitatif (PK)",
  "Literasi dalam Bahasa Indonesia (LBI)", "Literasi dalam Bahasa Inggris (LBE)",
  "Penalaran Matematika (PM)",
] as const;

export const CONSULTATION_SUBJECT_OPTIONS = [...SUBJECT_OPTIONS] as const;

export const STUDY_DAY_OPTIONS = [
  "Senin, Rabu, Jumat", 
  "Selasa, Kamis, Sabtu", 
  "Senin, Selasa, Kamis, Sabtu (Khusus UTBK)"
] as const;

export const SESSION_HOUR_OPTIONS = [
  "Sesi 1 Reguler (14:30 - 16:00)", "Sesi 2 Reguler (16:00 - 17:30)", "Sesi 3 Reguler (17:30 - 19:00)",
  "Sesi 1 Sabtu (10:00 - 11:30)", "Sesi 2 Sabtu (11:30 - 13:00)", "Sesi 3 Sabtu (13:00 - 14:30)"
] as const;

export const TASK_TARGET_TYPE = { CLASS: "KELAS", STUDENT: "SISWA" } as const;
export type TaskTargetType = typeof TASK_TARGET_TYPE[keyof typeof TASK_TARGET_TYPE];

export const MATERIAL_TYPE = { VIDEO: "VIDEO", DOCUMENT: "DOKUMEN", LINK: "LINK" } as const;
export type MaterialType = typeof MATERIAL_TYPE[keyof typeof MATERIAL_TYPE];