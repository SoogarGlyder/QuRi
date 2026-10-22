export const QUIZ_STATUS = {
  ONGOING:   "BERJALAN",
  COMPLETED: "SELESAI",
  TIMEOUT:   "TIMEOUT",
} as const;
export type QuizStatus = (typeof QUIZ_STATUS)[keyof typeof QUIZ_STATUS];

/** Nilai kategori dan target adalah asumsi; migrasi 004 (langkah `values`) memverifikasinya terhadap database. */
export const QUIZ_CATEGORY = { CLASS: "CLASS", INDEPENDENT: "INDEPENDENT" } as const;
export type QuizCategory = (typeof QUIZ_CATEGORY)[keyof typeof QUIZ_CATEGORY];

export const QUIZ_TARGET_TYPE = { CLASS: "CLASS", SPECIFIC_STUDENTS: "SPECIFIC_STUDENTS" } as const;
export type QuizTargetType = (typeof QUIZ_TARGET_TYPE)[keyof typeof QUIZ_TARGET_TYPE];

export const QUESTION_TYPE = {
  MULTIPLE_CHOICE:         "PG",
  COMPLEX_MULTIPLE_CHOICE: "PG_KOMPLEKS",
  TRUE_FALSE:              "BENAR_SALAH",
  SHORT_ANSWER:            "ISIAN_SINGKAT",
} as const;
export type QuestionType = (typeof QUESTION_TYPE)[keyof typeof QUESTION_TYPE];

export const ATTEMPT_STATUS = {
  RUNNING:   "BERJALAN",
  SUBMITTED: "DIKUMPULKAN",
  EXPIRED:   "KEDALUWARSA",
} as const;
export type AttemptStatus = (typeof ATTEMPT_STATUS)[keyof typeof ATTEMPT_STATUS];

export const RADAR_STATUS = {
  DONE:        "SELESAI",
  WORKING:     "MENGERJAKAN",
  NOT_STARTED: "BELUM_MULAI",
} as const;
export type RadarStatus = (typeof RADAR_STATUS)[keyof typeof RADAR_STATUS];

/** Rute halaman guru yang datanya bergantung pada kuis. */
export const CBT_PATH = { RADAR: "/teacher/cbt-radar", TASK: "/teacher/task" } as const;