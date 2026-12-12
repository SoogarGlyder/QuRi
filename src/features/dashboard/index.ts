import "server-only";
export type {
  AdminDashboardDataDTO,
  BriefConsultationDTO,
  CompactPopulatedTeacher,
  ConsultationStatsDTO,
  MaterialEntry,
  MissionEntry,
  ScheduleEntry,
  StudentDashboardDataDTO,
  StudySessionEntry,
  TeacherAttendanceEntry,
  TeacherDashboardDataDTO,
  UserLoginDTO,
} from "./types/dashboard.type";
export { toAttendanceEntry, toScheduleEntry, toStudySessionEntry } from "./mappers/entry.mapper";
export { loadStudentDashboard } from "./services/student-dashboard.service";
export { loadTeacherDashboard } from "./services/teacher-dashboard.service";
export { toUserLoginDto } from "./mappers/user.mapper";