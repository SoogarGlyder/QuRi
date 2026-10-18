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
  findActiveStudentsInClass,
  findTeacherByCodeOrName,
  findTeachers,
} from "./repositories/user.repository";
export type { TeacherSummary } from "./repositories/user.repository";
export type { StudentProfile } from "./schemas/user-record.schema";
export type {
  ClassStudent,
  TeacherCandidate,
  TeacherLookup,
} from "./repositories/user.repository";
export { findActiveStudentsForLeaderboard } from "./repositories/user.repository";
export type { LeaderboardCandidate } from "./repositories/user.repository";