import "server-only";

import {
  compareSessionPriority,
  findSessionsForSchedule,
  patchScheduleSessions,
  splitLegacyStatus,
  upsertManualAttendance,
  type ManualAttendanceRecord,
  type ScheduleSessionRow,
  type SessionPatch,
} from "@/features/attendance";
import { SESSION_STATUS } from "@/features/attendance/constants/attendance.const";
import {
  findScheduleById,
  saveScheduleJournalContent,
  type ScheduleRecord,
} from "@/features/schedule/repositories/schedule.repository";
import type { JournalContent, JournalEntry } from "@/features/schedule/schemas/journal.schema";
import {
  canEditJournalExtras,
  canReadJournal,
  canWriteJournal,
  type ScheduleActor,
} from "@/features/schedule/services/schedule-policy.service";
import type {
  JournalDetail,
  JournalSaveResult,
  JournalScheduleDto,
  JournalSkipReason,
  JournalStudentData,
} from "@/features/schedule/types/journal.type";
import { findActiveStudentsInClass, type ClassStudent } from "@/features/users";
import { SYSTEM_LABEL } from "@/shared/constants/ui.const";
import { timeUtil } from "@/shared/utils/time.util";

export type LoadJournalOutcome =
  | { readonly status: "ok"; readonly detail: JournalDetail }
  | { readonly status: "not_found" | "denied" };

export type SaveJournalOutcome =
  | { readonly status: "saved"; readonly result: JournalSaveResult }
  | {
      readonly status: "not_found" | "denied" | "future_schedule" | "invalid_schedule_time";
    };

export interface SaveJournalInput {
  readonly scheduleId: string;
  readonly content: JournalContent;
  readonly entries: readonly JournalEntry[];
}

interface JournalRoster {
  readonly students: readonly ClassStudent[];
  readonly sessions: readonly ScheduleSessionRow[];
}

interface PlanContext {
  readonly schedule: ScheduleRecord;
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly canEditExtras: boolean;
  readonly studentById: ReadonlyMap<string, ClassStudent>;
  readonly sessionById: ReadonlyMap<string, ScheduleSessionRow>;
  readonly sessionByStudent: ReadonlyMap<string, ScheduleSessionRow>;
}

type ResolvedTarget =
  | {
      readonly kind: "target";
      readonly student: ClassStudent;
      readonly session: ScheduleSessionRow | undefined;
    }
  | { readonly kind: "rejected"; readonly studentId: string | null; readonly reason: JournalSkipReason };

interface EntryPlan {
  readonly studentId: string | null;
  readonly patch: SessionPatch | undefined;
  readonly create: ManualAttendanceRecord | undefined;
  readonly skipReason: JournalSkipReason | undefined;
}

const IGNORED_PLAN: EntryPlan = {
  studentId: null,
  patch: undefined,
  create: undefined,
  skipReason: undefined,
};

function toScheduleDto(schedule: ScheduleRecord): JournalScheduleDto {
  return {
    _id: schedule.id,
    branchCode: schedule.branchCode,
    targetClass: schedule.targetClass,
    date: schedule.date,
    subjectName: schedule.subjectName,
    meetingNumber: schedule.meetingNumber,
    teacherId: schedule.teacherId,
    teacherName: schedule.teacherName,
    teacherCode: schedule.teacherCode,
    startTime: schedule.startTime,
    endTime: schedule.endTime,
    chapter: schedule.chapter,
    subChapter: schedule.subChapter,
    boardGallery: schedule.boardGallery,
    groupPhoto: schedule.groupPhoto,
  };
}

/** Sesi terbaik per siswa: selesai > berjalan > lainnya, lalu yang terbaru, lalu yang tertaut ke jadwal. */
function pickSessionPerStudent(
  sessions: readonly ScheduleSessionRow[],
): ReadonlyMap<string, ScheduleSessionRow> {
  const ranked = [...sessions].sort(
    (first, second) =>
      compareSessionPriority(first, second) || Number(first.isLinked) - Number(second.isLinked),
  );

  return new Map(ranked.map((session) => [session.studentId, session] as const));
}

/** Status lama berkurung ("sakit (demam)") dibaca sebagai status + catatan sampai migrasi attendance 001 dijalankan. */
function readCleanStatus(session: ScheduleSessionRow): string {
  return splitLegacyStatus(session.status)?.status ?? session.status;
}

function readNotes(session: ScheduleSessionRow): string {
  return session.notes ?? splitLegacyStatus(session.status)?.notes ?? "";
}

function toStudentData(
  student: ClassStudent,
  session: ScheduleSessionRow | undefined,
): JournalStudentData {
  if (session === undefined) {
    return {
      studentId: student.id,
      name: student.name,
      participantId: student.participantId,
      sessionId: null,
      attendanceStatus: SYSTEM_LABEL.NOT_ATTENDED,
      notes: "",
      startTime: null,
      endTime: null,
      lateMinutes: 0,
      extraConsulMinutes: 0,
      testScore: "",
    };
  }

  return {
    studentId: student.id,
    name: student.name,
    participantId: student.participantId,
    sessionId: session.id,
    attendanceStatus: readCleanStatus(session),
    notes: readNotes(session),
    startTime: session.startTime,
    endTime: session.endTime,
    lateMinutes: session.lateMinutes,
    extraConsulMinutes: session.extraConsulMinutes,
    testScore: session.testScore ?? "",
  };
}

async function loadRoster(schedule: ScheduleRecord): Promise<JournalRoster> {
  const students = await findActiveStudentsInClass({
    branchCode: schedule.branchCode,
    studentClass: schedule.targetClass,
  });
  const sessions = await findSessionsForSchedule({
    scheduleId: schedule.id,
    branchCode: schedule.branchCode,
    subjectName: schedule.subjectName,
    dayRange: timeUtil.getDayRange(schedule.date),
    studentIds: students.map(({ id }) => id),
  });

  return { students, sessions };
}

export async function loadJournal(
  actor: ScheduleActor,
  scheduleId: string,
): Promise<LoadJournalOutcome> {
  const schedule = await findScheduleById(scheduleId);
  if (schedule === null) return { status: "not_found" };
  if (!canReadJournal(actor, schedule)) return { status: "denied" };

  const { students, sessions } = await loadRoster(schedule);
  const sessionByStudent = pickSessionPerStudent(sessions);

  return {
    status: "ok",
    detail: {
      schedule: toScheduleDto(schedule),
      studentData: students.map((student) => toStudentData(student, sessionByStudent.get(student.id))),
    },
  };
}

function resolveTarget(entry: JournalEntry, context: PlanContext): ResolvedTarget {
  if (entry.sessionId !== null) {
    const session = context.sessionById.get(entry.sessionId);
    const student = session === undefined ? undefined : context.studentById.get(session.studentId);

    return session === undefined || student === undefined
      ? { kind: "rejected", studentId: null, reason: "UNKNOWN_SESSION" }
      : { kind: "target", student, session };
  }

  if (entry.studentId === null) return { kind: "rejected", studentId: null, reason: "UNKNOWN_SESSION" };

  const student = context.studentById.get(entry.studentId);
  if (student === undefined) {
    return { kind: "rejected", studentId: entry.studentId, reason: "NOT_IN_CLASS" };
  }

  return { kind: "target", student, session: context.sessionByStudent.get(student.id) };
}

function isStatusProtected(session: ScheduleSessionRow): boolean {
  return session.status === SESSION_STATUS.ONGOING.id || session.earnedExp > 0;
}

function hasPatchFields(patch: SessionPatch): boolean {
  return (
    patch.status !== undefined ||
    patch.notes !== undefined ||
    patch.testScore !== undefined ||
    patch.extraConsulMinutes !== undefined ||
    patch.endTime !== undefined
  );
}

function planExistingSession(
  entry: JournalEntry,
  student: ClassStudent,
  session: ScheduleSessionRow,
  context: PlanContext,
): EntryPlan {
  const isStatusChange = entry.status !== null && entry.status !== readCleanStatus(session);
  const isStatusLocked = isStatusChange && isStatusProtected(session);
  const nextStatus = isStatusChange && !isStatusLocked ? entry.status : null;

  const patch: SessionPatch = {
    sessionId: session.id,
    studentId: student.id,
    ...(nextStatus !== null && {
      status: nextStatus,
      ...(nextStatus === SESSION_STATUS.COMPLETED.id && { endTime: context.endsAt }),
    }),
    ...(entry.notes !== undefined && { notes: entry.notes }),
    ...(entry.testScore !== undefined && { testScore: entry.testScore }),
    ...(context.canEditExtras &&
      entry.extraConsulMinutes !== undefined && { extraConsulMinutes: entry.extraConsulMinutes }),
  };

  return {
    studentId: student.id,
    patch: hasPatchFields(patch) ? patch : undefined,
    create: undefined,
    skipReason: isStatusLocked ? "STATUS_LOCKED" : undefined,
  };
}

function planNewSession(entry: JournalEntry, student: ClassStudent, context: PlanContext): EntryPlan {
  if (entry.status === null) return IGNORED_PLAN;

  return {
    studentId: student.id,
    patch: undefined,
    skipReason: undefined,
    create: {
      branchCode: context.schedule.branchCode,
      studentId: student.id,
      studentName: student.name,
      scheduleId: context.schedule.id,
      subjectName: context.schedule.subjectName,
      startTime: context.startsAt,
      endTime: entry.status === SESSION_STATUS.COMPLETED.id ? context.endsAt : context.startsAt,
      status: entry.status,
      notes: entry.notes ?? null,
      testScore: entry.testScore,
    },
  };
}

async function applyEntries(
  actor: ScheduleActor,
  schedule: ScheduleRecord,
  entries: readonly JournalEntry[],
  window: { readonly startsAt: Date; readonly endsAt: Date },
): Promise<JournalSaveResult> {
  const { students, sessions } = await loadRoster(schedule);
  const context: PlanContext = {
    schedule,
    ...window,
    canEditExtras: canEditJournalExtras(actor),
    studentById: new Map(students.map((student) => [student.id, student] as const)),
    sessionById: new Map(sessions.map((session) => [session.id, session] as const)),
    sessionByStudent: pickSessionPerStudent(sessions),
  };

  const resolved = entries.map((entry) => ({ entry, target: resolveTarget(entry, context) }));
  const plans = resolved.map(({ entry, target }, index): EntryPlan => {
    if (target.kind === "rejected") {
      return { ...IGNORED_PLAN, studentId: target.studentId, skipReason: target.reason };
    }

    const firstIndex = resolved.findIndex(
      (other) => other.target.kind === "target" && other.target.student.id === target.student.id,
    );
    if (firstIndex < index) {
      return { ...IGNORED_PLAN, studentId: target.student.id, skipReason: "DUPLICATE_ENTRY" };
    }

    return target.session === undefined
      ? planNewSession(entry, target.student, context)
      : planExistingSession(entry, target.student, target.session, context);
  });

  const patches = plans.flatMap((plan) => (plan.patch === undefined ? [] : [plan.patch]));
  const creations = plans.flatMap((plan) => (plan.create === undefined ? [] : [plan.create]));

  const [updatedCount, creationResults] = await Promise.all([
    patchScheduleSessions(patches),
    Promise.all(creations.map((record) => upsertManualAttendance(record))),
  ]);

  return {
    updatedCount,
    createdCount: creationResults.filter(({ wasCreated }) => wasCreated).length,
    skipped: plans.flatMap((plan) =>
      plan.skipReason === undefined ? [] : [{ studentId: plan.studentId, reason: plan.skipReason }],
    ),
  };
}

/**
 * Satu pintu untuk jurnal admin dan guru. Isi jurnal disimpan lebih dulu; entri siswa hanya
 * menyentuh siswa aktif di kelas dan cabang jadwal ini. Status absensi sesi yang berjalan atau
 * sudah memberi EXP tidak diubah (nilai dan catatannya tetap tersimpan).
 */
export async function saveJournal(
  actor: ScheduleActor,
  input: SaveJournalInput,
  now: Date = new Date(),
): Promise<SaveJournalOutcome> {
  const schedule = await findScheduleById(input.scheduleId);
  if (schedule === null) return { status: "not_found" };
  if (!canWriteJournal(actor, schedule)) return { status: "denied" };

  const dateKey = timeUtil.getJakartaDateString(schedule.date);
  if (dateKey > timeUtil.getJakartaDateString(now)) return { status: "future_schedule" };

  const startsAt = timeUtil.buildJakartaDateTime(dateKey, schedule.startTime);
  const endsAt = timeUtil.buildJakartaDateTime(dateKey, schedule.endTime);
  if (startsAt === null || endsAt === null) return { status: "invalid_schedule_time" };

  const wasSaved = await saveScheduleJournalContent(schedule.id, schedule.branchCode, input.content);
  if (!wasSaved) return { status: "not_found" };

  const result =
    input.entries.length === 0
      ? { updatedCount: 0, createdCount: 0, skipped: [] }
      : await applyEntries(actor, schedule, input.entries, { startsAt, endsAt });

  return { status: "saved", result };
}