/**
 * Nama model Mongoose = argumen pertama `mongoose.model(...)`.
 * Nama ini juga menentukan nama koleksi (mis. "User" → "users"). MENGUBAH nilai yang sudah
 * dipakai di production membuat aplikasi membaca koleksi lain (data tampak hilang),
 * jadi ubah hanya bersama migrasi data.
 *
 * Sengaja tanpa `server-only`: file ini hanya berisi string, dan model harus bisa
 * diimpor oleh skrip (scripts/create-indexes.ts) dan test.
 */
export const DB_MODELS = {
  USER: "User",
  SCHEDULE: "Schedule",
  STUDY_SESSION: "StudySession",
  QUIZ: "Quiz",
  QUIZ_RESULT: "QuizResult",
  QUESTION_BANK: "QuestionBank",
  TEACHER_ATTENDANCE: "TeacherAttendance",
  LOGIN_ATTEMPT: "LoginAttempt",
} as const;

export type DbModelName = (typeof DB_MODELS)[keyof typeof DB_MODELS];