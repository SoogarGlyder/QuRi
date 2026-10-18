// Constants & Schemas
export { buildSessionBranchCodes } from "./constants/legacy-data.const";

export { MANUAL_ATTENDANCE_STATUSES } from "./schemas/attendance.schema";
export type { ManualAttendanceStatus } from "./schemas/attendance.schema";


// Repositories
export {
  findConsultationSessionsOfTeacher,
  findLinkedClassSessions,
  findSessionsInRange,
  findStaffAttendanceInRange,
  findUnlinkedClassSessions,
} from "./repositories/activity-report.repository";
export type {
  ClassSessionRow,
  SessionRow,
  StaffAttendanceRow,
} from "./repositories/activity-report.repository";

export {
  countSessionsOfSchedule,
  findSessionsForSchedule,
  hasPresentSession,
  patchScheduleSessions,
  setScheduleTestScore,
} from "./repositories/session-journal.repository";
export type {
  ScheduleSessionRow,
  SessionPatch,
} from "./repositories/session-journal.repository";

export { resolveStudyPointsBranchCodes as resolveSessionBranchCodes } from "./repositories/study-points.pipeline";
export type { StudyPointsBranchScope } from "./repositories/study-points.pipeline";

export { findStudyPointsRanking } from "./repositories/study-points.repository";
export type { StudyPointsRow } from "./repositories/study-points.repository";

export { findCompletedStudyStats } from "./repositories/study-stats.repository";
export type { CompletedStudyStats } from "./repositories/study-stats.repository";

export { upsertManualAttendance } from "./repositories/study-session.repository";
export type { ManualAttendanceRecord } from "./repositories/study-session.repository";


// Services
export { compareSessionPriority } from "./services/attendance-calculator.service";

export { splitLegacyStatus } from "./services/legacy-status.service";

export {
  deleteStudySessionsOfStudent,
  renameCompanionTeacherInStudySessions,
  renameStudentInStudySessions,
  renameTeacherInAttendance,
} from "./services/user-reference.service";