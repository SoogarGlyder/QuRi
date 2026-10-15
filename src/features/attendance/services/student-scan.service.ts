import "server-only";

import { createLogger } from "@/core/observability/logger";
import {
  SESSION_NOTE,
  type ScanRejectionReason,
} from "@/features/attendance/constants/attendance-message.const";
import {
  ATTENDANCE_CONFIG,
  BARCODE_PREFIX,
  SESSION_STATUS,
} from "@/features/attendance/constants/attendance.const";
import { buildSessionBranchCodes } from "@/features/attendance/constants/legacy-data.const";
import {
  closeStaleOngoingSessions,
  countDistinctConsultationSubjectsOfDay,
  createClassSession,
  createConsultationSession,
  findClassSession,
  findOngoingConsultation,
  sumConsultationExpOfDay,
  transitionOngoingSession,
  type StoredSession,
} from "@/features/attendance/repositories/study-session.repository";
import {
  INDEPENDENT_COMPANION,
  type ScanInput,
} from "@/features/attendance/schemas/attendance.schema";
import { verifyAttendanceLocation } from "@/features/attendance/services/location-verification.service";
import { verifyClassQr } from "@/features/attendance/services/qr-token.service";
import {
  addMinutes,
  calculateElapsedMinutes,
  calculateLateMinutes,
  evaluateScanWindow,
  resolveConsultationCredit,
} from "@/features/attendance/services/scan-policy.service";
import type { AuthContext } from "@/features/auth/services/guard.service";
import { GAMIFICATION } from "@/features/gamification/constants/gamification.const";
import { awardExperience, recordMissionEvent, type MissionEvent } from "@/features/gamification";
import { findScheduleForAttendance } from "@/features/schedule";
import {
  findActiveTeacherInBranch,
  findStudentProfileById,
  type StudentProfile,
} from "@/features/users";
import { timeUtil, type DateRange } from "@/shared/utils/time.util";

const logger = createLogger("student-scan.service");

export type ScanOutcome =
  | { readonly status: "class_checked_in"; readonly lateMinutes: number }
  | { readonly status: "class_checked_out"; readonly earnedExp: number }
  | { readonly status: "consultation_started"; readonly subjectName: string }
  | {
      readonly status: "consultation_finished";
      readonly earnedExp: number;
      readonly wasExpCapped: boolean;
    }
  | { readonly status: "consultation_cancelled"; readonly minimumMinutes: number }
  | {
      readonly status: "rejected";
      readonly reason: ScanRejectionReason;
      readonly detail: string;
    };

interface ScanContext {
  readonly student: AuthContext;
  readonly profile: StudentProfile;
  readonly input: ScanInput;
  readonly now: Date;
  readonly todayKey: string;
  readonly dayRange: DateRange;
  readonly branchCodes: readonly string[];
}

function reject(reason: ScanRejectionReason, detail: string = ""): ScanOutcome {
  return { status: "rejected", reason, detail };
}

function detectScanKind(qrText: string): "class" | "consultation" | null {
  if (qrText === BARCODE_PREFIX.CONSULTATION) return "consultation";
  if (qrText.startsWith(BARCODE_PREFIX.CLASS)) return "class";
  return null;
}

function checkLocation(context: ScanContext): ScanOutcome | null {
  const result = verifyAttendanceLocation({
    branchCode: context.student.branchCode,
    location: context.input.location,
    now: context.now,
  });

  return result.ok ? null : reject(result.reason, result.detail);
}

function recordMission(context: ScanContext, event: MissionEvent): Promise<number> {
  return recordMissionEvent({
    studentId: context.student.userId,
    branchCode: context.student.branchCode,
    dateKey: context.todayKey,
    event,
  });
}

// ---------------------------------------------------------------------------
// Kelas
// ---------------------------------------------------------------------------

async function checkInClass(context: ScanContext, scheduleId: string): Promise<ScanOutcome> {
  const { student, profile, now, todayKey } = context;

  const schedule = await findScheduleForAttendance(scheduleId);
  if (schedule === null) return reject("SCHEDULE_NOT_FOUND");
  if (schedule.branchCode !== student.branchCode) return reject("BRANCH_MISMATCH");
  if (timeUtil.getJakartaDateString(schedule.date) !== todayKey) return reject("SCHEDULE_NOT_TODAY");
  if (schedule.targetClass !== profile.studentClass) {
    return reject("WRONG_CLASS", schedule.targetClass);
  }

  const startsAt = timeUtil.buildJakartaDateTime(todayKey, schedule.startTime);
  const endsAt = timeUtil.buildJakartaDateTime(todayKey, schedule.endTime);
  if (startsAt === null || endsAt === null) {
    logger.error("Schedule has an invalid start or end time.", { scheduleId });
    return reject("SCHEDULE_INVALID_TIME");
  }

  const scanWindow = evaluateScanWindow(now, startsAt, endsAt);
  if (scanWindow === "too_early") {
    return reject("TOO_EARLY", String(ATTENDANCE_CONFIG.WINDOW_SCAN_IN_MINUTES));
  }
  if (scanWindow === "ended") return reject("CLASS_ENDED");

  const locationRejection = checkLocation(context);
  if (locationRejection !== null) return locationRejection;

  const lateMinutes = calculateLateMinutes(startsAt, now);
  const creation = await createClassSession({
    branchCode: student.branchCode,
    studentId: student.userId,
    studentName: profile.name,
    scheduleId,
    subjectName: schedule.subjectName,
    lateMinutes,
    startTime: now,
  });
  if (creation.status === "duplicate") return reject("ALREADY_CHECKED_IN");

  await recordMission(context, { kind: "arrived", at: now });

  return { status: "class_checked_in", lateMinutes };
}

async function checkOutClass(context: ScanContext, session: StoredSession): Promise<ScanOutcome> {
  const { student, now } = context;

  if (calculateElapsedMinutes(session.startTime, now) < ATTENDANCE_CONFIG.MIN_VALID_STUDY_MINUTES) {
    return reject("TOO_SHORT", String(ATTENDANCE_CONFIG.MIN_VALID_STUDY_MINUTES));
  }

  const earnedExp = GAMIFICATION.EXP.CLASS_ATTENDANCE;
  const wasTransitioned = await transitionOngoingSession(session.id, student.userId, {
    status: SESSION_STATUS.COMPLETED.id,
    endTime: now,
    earnedExp,
  });
  // Hanya pemanggil yang memenangkan transisi yang mendapat EXP.
  if (!wasTransitioned) return reject("ALREADY_COMPLETED");

  await awardExperience({ userId: student.userId, amount: earnedExp, sessionId: session.id });
  await recordMission(context, { kind: "class_attended" });

  return { status: "class_checked_out", earnedExp };
}

async function handleClassScan(context: ScanContext): Promise<ScanOutcome> {
  const verification = verifyClassQr(context.input.qrText, context.now);
  if (verification.status !== "valid") {
    return reject(verification.status === "expired" ? "QR_EXPIRED" : "QR_INVALID");
  }

  const existingSession = await findClassSession(context.student.userId, verification.scheduleId);
  if (existingSession === null) return checkInClass(context, verification.scheduleId);
  if (existingSession.status !== SESSION_STATUS.ONGOING.id) return reject("ALREADY_COMPLETED");

  return checkOutClass(context, existingSession);
}

// ---------------------------------------------------------------------------
// Konsultasi
// ---------------------------------------------------------------------------

async function startConsultation(context: ScanContext): Promise<ScanOutcome> {
  const { student, profile, input, now } = context;

  if (input.selectedSubject === undefined) return reject("SUBJECT_REQUIRED");
  if (input.selectedTeacher === undefined) return reject("TEACHER_REQUIRED");

  const isIndependent = input.selectedTeacher === INDEPENDENT_COMPANION;
  const companion = isIndependent
    ? null
    : await findActiveTeacherInBranch(input.selectedTeacher, student.branchCode);
  if (!isIndependent && companion === null) return reject("COMPANION_INVALID");

  const locationRejection = checkLocation(context);
  if (locationRejection !== null) return locationRejection;

  const creation = await createConsultationSession({
    branchCode: student.branchCode,
    studentId: student.userId,
    studentName: profile.name,
    subjectName: input.selectedSubject,
    companionTeacherId: companion?.id ?? null,
    companionTeacherName: companion?.name ?? null,
    startTime: now,
  });
  if (creation.status === "duplicate") return reject("CONSULTATION_ONGOING");

  await recordMission(context, { kind: "arrived", at: now });

  return { status: "consultation_started", subjectName: input.selectedSubject };
}

function buildCreditNotes(credit: ReturnType<typeof resolveConsultationCredit>): string | undefined {
  const notes = [
    ...(credit.wasDurationCapped
      ? [SESSION_NOTE.DURATION_CAPPED(ATTENDANCE_CONFIG.MAX_CONSULTATION_MINUTES)]
      : []),
    ...(credit.wasExpCapped ? [SESSION_NOTE.DAILY_EXP_CAP_REACHED] : []),
  ];

  return notes.length === 0 ? undefined : notes.join("; ");
}

async function finishConsultation(
  context: ScanContext,
  session: StoredSession,
): Promise<ScanOutcome> {
  const { student, now, dayRange, branchCodes } = context;
  const elapsedMinutes = calculateElapsedMinutes(session.startTime, now);

  if (elapsedMinutes < ATTENDANCE_CONFIG.MIN_VALID_CONSULTATION) {
    // Rekaman dipertahankan (tidak dihapus): status ABSENT + catatan alasan.
    const wasCancelled = await transitionOngoingSession(session.id, student.userId, {
      status: SESSION_STATUS.ABSENT.id,
      endTime: now,
      earnedExp: 0,
      notes: SESSION_NOTE.CONSULTATION_TOO_SHORT(ATTENDANCE_CONFIG.MIN_VALID_CONSULTATION),
    });

    return wasCancelled
      ? { status: "consultation_cancelled", minimumMinutes: ATTENDANCE_CONFIG.MIN_VALID_CONSULTATION }
      : reject("ALREADY_COMPLETED");
  }

  const expEarnedToday = await sumConsultationExpOfDay({
    studentId: student.userId,
    branchCodes,
    range: dayRange,
  });
  const credit = resolveConsultationCredit({ elapsedMinutes, expEarnedToday });

  const wasTransitioned = await transitionOngoingSession(session.id, student.userId, {
    status: SESSION_STATUS.COMPLETED.id,
    endTime: addMinutes(session.startTime, credit.countedMinutes),
    earnedExp: credit.grantedExp,
    notes: buildCreditNotes(credit),
  });
  if (!wasTransitioned) return reject("ALREADY_COMPLETED");

  await awardExperience({
    userId: student.userId,
    amount: credit.grantedExp,
    sessionId: session.id,
  });
  const distinctSubjectCount = await countDistinctConsultationSubjectsOfDay({
    studentId: student.userId,
    branchCodes,
    range: dayRange,
  });
  await recordMission(context, {
    kind: "consultation_finished",
    durationMinutes: credit.countedMinutes,
    endedAt: now,
    distinctSubjectCount,
  });

  return {
    status: "consultation_finished",
    earnedExp: credit.grantedExp,
    wasExpCapped: credit.wasExpCapped,
  };
}

async function handleConsultationScan(context: ScanContext): Promise<ScanOutcome> {
  const ongoingSession = await findOngoingConsultation(context.student.userId);

  return ongoingSession === null
    ? startConsultation(context)
    : finishConsultation(context, ongoingSession);
}

// ---------------------------------------------------------------------------
// Pintu masuk
// ---------------------------------------------------------------------------

export async function processAttendanceScan(
  student: AuthContext,
  input: ScanInput,
  now: Date = new Date(),
): Promise<ScanOutcome> {
  const scanKind = detectScanKind(input.qrText);
  if (scanKind === null) return reject("QR_UNRECOGNIZED");

  const dayRange = timeUtil.getDayRange(now);
  const branchCodes = buildSessionBranchCodes(student.branchCode);

  // Sesi yang lupa check-out di hari sebelumnya ditutup sebagai PENALTY sebelum apa pun diproses.
  const closedCount = await closeStaleOngoingSessions({
    studentId: student.userId,
    branchCodes,
    before: dayRange.start,
    note: SESSION_NOTE.STALE_AUTO_CLOSED,
  });
  if (closedCount > 0) {
    logger.warn("Closed stale ongoing sessions as penalty.", {
      studentId: student.userId,
      closedCount,
    });
  }

  const profile = await findStudentProfileById(student.userId);
  if (profile === null) return reject("PROFILE_MISSING");

  const context: ScanContext = {
    student,
    profile,
    input,
    now,
    todayKey: timeUtil.getJakartaDateString(now),
    dayRange,
    branchCodes,
  };

  return scanKind === "class" ? handleClassScan(context) : handleConsultationScan(context);
}