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