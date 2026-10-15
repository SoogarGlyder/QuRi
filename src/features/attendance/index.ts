export {
  deleteStudySessionsOfStudent,
  renameCompanionTeacherInStudySessions,
  renameStudentInStudySessions,
  renameTeacherInAttendance,
} from "./services/user-reference.service";

export { findCompletedStudyStats } from "./repositories/study-stats.repository";
export type { CompletedStudyStats } from "./repositories/study-stats.repository";