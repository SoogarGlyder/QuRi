export {
  findAccountInScope,
  findActiveTeacherInBranch,
  findActiveTeachersInBranch,
  findStudentProfileById,
  findStudentSummaries,
  incrementTotalExp,
  findUserNameById,
} from "./repositories/user.repository";
export type { TeacherSummary } from "./repositories/user.repository";
export type { StudentProfile } from "./schemas/user-record.schema";
export {
  findActiveStudentsInClass,
  findTeacherByCodeOrName,
  findTeachers,
} from "./repositories/user.repository";
export type {
  ClassStudent,
  TeacherCandidate,
  TeacherLookup,
} from "./repositories/user.repository";