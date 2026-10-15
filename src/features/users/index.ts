export {
  findAccountInScope,
  findActiveTeacherInBranch,
  findActiveTeachersInBranch,
  findStudentProfileById,
  findStudentSummaries,
  incrementTotalExp,
} from "./repositories/user.repository";
export type { TeacherSummary } from "./repositories/user.repository";
export type { StudentProfile } from "./schemas/user-record.schema";