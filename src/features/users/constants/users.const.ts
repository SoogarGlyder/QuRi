export const USER_ROLE = {
  STUDENT:  { id: "siswa",    label: "Siswa",         home: "/" },
  ADMIN:    { id: "admin",    label: "Administrator", home: "/admin" },
  TEACHER:  { id: "pengajar", label: "Pengajar",      home: "/" },
} as const;
export type UserRole = typeof USER_ROLE[keyof typeof USER_ROLE]["id"];

export const TEACHER_RANK = {
  FREELANCE:      "FREELANCE",
  FULL_TIME:      "TETAP",
  HOMEROOM:       "KAKAK_ASUH",
  ACADEMIC_STAFF: "STAFF_AKADEMIK",
} as const;
export type TeacherRank = typeof TEACHER_RANK[keyof typeof TEACHER_RANK];

export const USER_STATUS = {
  ACTIVE:   "aktif",
  INACTIVE: "tidak aktif",
} as const;
export type UserStatus = typeof USER_STATUS[keyof typeof USER_STATUS];