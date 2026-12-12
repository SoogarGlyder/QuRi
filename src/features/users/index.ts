export {
  findAccountInScope,
  findActiveTeacherInBranch,
  findActiveTeachersInBranch,
  findStudentProfileById,
  findStudentSummaries,
  incrementTotalExp,
  findUserNameById,
  decrementTotalExp,
  findActiveStudentIdsInScope,
  findActiveStudentsForLeaderboard,
  findActiveStudentsInClass,
  findTeacherByCodeOrName,
  findTeachers,
  findPersonLabels,
  findStudentReportProfile,
  findStudentsForDashboard,
  findTeacherReportProfile,
} from "./repositories/user.repository";

export type {
  TeacherSummary,
  DashboardStudent,
  PersonLabel,
  StudentReportProfile,
  TeacherReportProfile,
  LeaderboardCandidate,
  ClassStudent,
  TeacherCandidate,
  TeacherLookup,
} from "./repositories/user.repository";
export type { StudentProfile } from "./schemas/user-record.schema";
export { findCurrentUserProfile } from "./repositories/user.repository";
export type { CurrentUserProfile } from "./repositories/user.repository";