export {
  deleteStudySessionsOfStudent,
  renameCompanionTeacherInStudySessions,
  renameStudentInStudySessions,
  renameTeacherInAttendance,
} from "./services/user-reference.service";

export { findCompletedStudyStats } from "./repositories/study-stats.repository";
export type { CompletedStudyStats } from "./repositories/study-stats.repository";

export {
  countSessionsOfSchedule,
  findSessionsForSchedule,
  patchScheduleSessions,
} from "./repositories/session-journal.repository";
export type {
  ScheduleSessionRow,
  SessionPatch,
} from "./repositories/session-journal.repository";
export { upsertManualAttendance } from "./repositories/study-session.repository";
export type { ManualAttendanceRecord } from "./repositories/study-session.repository";
export { MANUAL_ATTENDANCE_STATUSES } from "./schemas/attendance.schema";
export type { ManualAttendanceStatus } from "./schemas/attendance.schema";
export { compareSessionPriority } from "./services/attendance-calculator.service";
export { splitLegacyStatus } from "./services/legacy-status.service";
export { hasPresentSession, setScheduleTestScore } from "./repositories/session-journal.repository";
export { findStudyPointsRanking } from "./repositories/study-points.repository";
export type { StudyPointsRow } from "./repositories/study-points.repository";
export type { StudyPointsBranchScope } from "./repositories/study-points.pipeline";