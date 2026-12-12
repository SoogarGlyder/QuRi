/**
 * @fileoverview Constants and limits specific to the Attendance and Study Session domain.
 */

export const ATTENDANCE_CONFIG = {
  WINDOW_SCAN_IN_MINUTES:       30,
  LATE_TOLERANCE_MINUTES:       15,
  CLASS_SESSION_MINUTES:        90,
  MIN_VALID_STUDY_MINUTES:      15,
  DEFAULT_CONSULTATION_MINUTES: 30,
  MIN_VALID_CONSULTATION:       15,
  MAX_EXTRA_CONSULTATION:       9999,
  RADIUS_TOLERANCE_METERS:      150,
  MAX_LOCATION_ACCURACY_METERS: 100,
  MAX_LOCATION_AGE_MS:          30_000,
  QR_TOKEN_WINDOW_SECONDS:             60,
  QR_TOKEN_ACCEPTED_PAST_WINDOWS:      1,
  QR_TOKEN_ACCEPTED_FUTURE_WINDOWS:    1,
  MAX_QR_TEXT_LENGTH:                  128,
  MAX_CONSULTATION_MINUTES:            180,
  MAX_CONSULTATION_EXP_PER_DAY:        200,
  MAX_FORCE_STOP_MINUTES:              300,
  SESSION_NOTES_MAX_LENGTH:            255,
  CONSULTATION_HISTORY_DEFAULT_DAYS:   90,
  CONSULTATION_HISTORY_PAGE_SIZE:      20,
  CONSULTATION_HISTORY_MAX_PAGE_SIZE:  50,
  MIN_STAFF_SHIFT_MINUTES:             5,
} as const;

export const SESSION_TYPE = { 
  CLASS:        "kelas", 
  CONSULTATION: "konsul" 
} as const;
export type SessionType = typeof SESSION_TYPE[keyof typeof SESSION_TYPE];

export const SESSION_STATUS = {
  COMPLETED:  { id: "selesai",     label: "Selesai",           color: "#4ade80", bg: "#dcfce3" },
  ONGOING:    { id: "berjalan",    label: "Berjalan",          color: "#facc15", bg: "#fef9c3" },
  ABSENT:     { id: "tidak hadir", label: "Tidak Hadir",       color: "#9ca3af", bg: "#f3f4f6" },
  ALPA:       { id: "alpa",        label: "Alpa",              color: "#ef4444", bg: "#fee2e2" },
  SICK:       { id: "sakit",       label: "Sakit",             color: "#f97316", bg: "#ffedd5" },
  EXCUSED:    { id: "izin",        label: "Izin",              color: "#3b82f6", bg: "#dbeafe" },
  PENALTY:    { id: "pinalti",     label: "Pinalti Lupa Scan", color: "#ef4444", bg: "#111827" },
} as const;
export type SessionStatusId = typeof SESSION_STATUS[keyof typeof SESSION_STATUS]["id"];

export const VIRTUAL_SESSION = {
  ID_PREFIX: "virtual_",
  FLAG_KEY:  "isVirtual",
} as const;

export const ABSENCE_REASON_OPTIONS = [
  { label: SESSION_STATUS.ALPA.label,    value: SESSION_STATUS.ALPA.id },
  { label: SESSION_STATUS.SICK.label,    value: SESSION_STATUS.SICK.id },
  { label: SESSION_STATUS.EXCUSED.label, value: SESSION_STATUS.EXCUSED.id },
] as const;

export const BARCODE_PREFIX = {
  CLASS:        "QR-KLS-",
  CONSULTATION: "QR-KONSUL",
  ADMIN:        "QR-ADMIN-STAFF",
} as const;

export const STAFF_NAME_FALLBACK = "Staf Quantum";

export const INDEPENDENT_COMPANION = "MANDIRI" as const;

export const SCAN_MODE = { 
  CLASS:        "kelas", 
  CONSULTATION: "konsul" 
} as const;
export type ScanMode = typeof SCAN_MODE[keyof typeof SCAN_MODE];

export const MANUAL_STUDENT_ATTENDANCE = {
  MAX_NOTE_LENGTH: 200,
} as const;

export const MANUAL_STAFF_ATTENDANCE = {
  ENTRY_TIME:      "12:00",
  EXIT_TIME:       "20:00",
  MAX_NOTE_LENGTH: 200,
} as const;
