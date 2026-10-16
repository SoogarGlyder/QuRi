export const DB_MODELS = {
  USER: "User",
  SCHEDULE: "Schedule",
  STUDY_SESSION: "StudySession",
  QUIZ: "Quiz",
  QUIZ_ATTEMPT: "QuizAttempt",
  QUIZ_RESULT: "QuizResult",
  QUESTION_BANK: "QuestionBank",
  TEACHER_ATTENDANCE: "TeacherAttendance",
  LOGIN_ATTEMPT: "LoginAttempt",
  STUDENT_MISSION: "StudentMission",
} as const;

export type DbModelName = (typeof DB_MODELS)[keyof typeof DB_MODELS];