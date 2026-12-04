import "server-only";

import { createLogger } from "@/core/observability/logger";
import { runInTransaction } from "@/core/infrastructure/database/transaction";
import { countSessionsOfSchedule } from "@/features/attendance";
import { buildBranchFilter } from "@/features/auth/services/access-policy.service";
import { ACADEMIC_PERIOD } from "@/features/learning/constants/academic.const";
import type { BatchRejection } from "@/features/schedule/constants/schedule-batch.const";
import {
  createScheduleRecord,
  createScheduleRecords,
  deleteScheduleRecord,
  findOverlappingSchedules,
  findScheduleById,
  findSchedulesInRange,
  updateScheduleRecord,
  type ScheduleChanges,
  type ScheduleRecord,
} from "@/features/schedule/repositories/schedule.repository";
import type {
  ScheduleCreateInput,
  ScheduleUpdateInput,
} from "@/features/schedule/schemas/schedule.schema";
import { findOverlapInBatch } from "@/features/schedule/services/schedule-batch-policy.service";
import {
  canManageSchedule,
  resolveClassScope,
  type ScheduleActor,
} from "@/features/schedule/services/schedule-policy.service";
import { findTeacherByCodeOrName, type TeacherCandidate } from "@/features/users";
import { timeUtil, type DateRange } from "@/shared/utils/time.util";

const logger = createLogger("schedule-management.service");

type TeacherFailure =
  | "teacher_not_found"
  | "teacher_ambiguous"
  | "teacher_without_code"
  | "teacher_branch_mismatch";

export type CreateScheduleOutcome =
  | {
      readonly status: "created";
      readonly scheduleId: string;
      readonly teacherId: string;
      readonly branchCode: string;
    }
  | { readonly status: "class_overlap" | Exclude<TeacherFailure, "teacher_branch_mismatch"> };

export type CreateBatchOutcome =
  | { readonly status: "created"; readonly savedCount: number; readonly branchCodes: readonly string[] }
  | { readonly status: "rejected"; readonly rowNumber: number; readonly reason: BatchRejection };

export type UpdateScheduleFailure =
  | {
      readonly status:
        | "not_found"
        | "denied"
        | "invalid_time_range"
        | "class_overlap"
        | TeacherFailure;
    }
  | { readonly status: "has_attendance"; readonly sessionCount: number };

export type UpdateScheduleOutcome =
  | { readonly status: "updated"; readonly changedFields: readonly string[] }
  | { readonly status: "unchanged" }
  | UpdateScheduleFailure;

export type DeleteScheduleOutcome =
  | { readonly status: "deleted" }
  | { readonly status: "not_found" | "denied" }
  | { readonly status: "has_attendance"; readonly sessionCount: number };

type TeacherChange = { readonly id: string; readonly name: string; readonly code: string };

type TeacherResolution =
  | { readonly status: "resolved"; readonly teacher: TeacherChange | null }
  | { readonly status: TeacherFailure };

interface ResolvedBatchRow {
  readonly input: ScheduleCreateInput;
  readonly teacher: TeacherChange;
  readonly branchCode: string;
}

function pickChange<T>(requested: T | undefined, current: T): T | undefined {
  return requested !== undefined && requested !== current ? requested : undefined;
}

function toTeacherChange(teacher: TeacherCandidate): TeacherChange | null {
  return teacher.teacherCode === null
    ? null
    : { id: teacher.id, name: teacher.name, code: teacher.teacherCode };
}

function getAcademicPeriodRange(): DateRange {
  return {
    start: timeUtil.getDayRange(ACADEMIC_PERIOD.START).start,
    end: timeUtil.getDayRange(ACADEMIC_PERIOD.END).end,
  };
}

function rejectRow(index: number, reason: BatchRejection): CreateBatchOutcome {
  return { status: "rejected", rowNumber: index + 1, reason };
}

/** Bentrokan jam pada guru yang sama hanya dicatat (tidak memblokir): guru bisa mengajar paralel. */
async function warnAboutTeacherClash(input: {
  readonly teacherId: string;
  readonly dateKey: string;
  readonly startTime: string;
  readonly endTime: string;
  readonly excludeScheduleId?: string;
}): Promise<void> {
  const clashes = await findOverlappingSchedules({
    scope: { teacherId: input.teacherId },
    dayRange: timeUtil.getDayRange(input.dateKey),
    startTime: input.startTime,
    endTime: input.endTime,
    excludeScheduleId: input.excludeScheduleId,
  });

  if (clashes.length > 0) {
    logger.warn("The teacher has overlapping schedules on that day.", {
      teacherId: input.teacherId,
      dateKey: input.dateKey,
      clashingScheduleIds: clashes.map(({ id }) => id),
    });
  }
}

export async function listSchedules(
  actor: ScheduleActor,
  range?: Partial<DateRange>,
): Promise<readonly ScheduleRecord[]> {
  const defaultRange = getAcademicPeriodRange();

  return findSchedulesInRange({
    branchFilter: buildBranchFilter(actor),
    range: { start: range?.start ?? defaultRange.start, end: range?.end ?? defaultRange.end },
    classes: resolveClassScope(actor) ?? undefined,
  });
}

export async function createSchedule(
  actor: ScheduleActor,
  input: ScheduleCreateInput,
): Promise<CreateScheduleOutcome> {
  const lookup = await findTeacherByCodeOrName({
    keyword: input.teacher,
    branchFilter: buildBranchFilter(actor),
    allowNameMatch: false,
  });
  if (lookup.status !== "found") {
    return { status: lookup.status === "ambiguous" ? "teacher_ambiguous" : "teacher_not_found" };
  }

  const teacher = toTeacherChange(lookup.teacher);
  if (teacher === null) return { status: "teacher_without_code" };

  // Cabang jadwal = cabang GURU (bukan cabang pembuat), sehingga super admin tidak menghasilkan jadwal "pusat".
  const branchCode = lookup.teacher.branchCode;

  const classOverlaps = await findOverlappingSchedules({
    scope: { branchCode, targetClass: input.targetClass },
    dayRange: timeUtil.getDayRange(input.date),
    startTime: input.startTime,
    endTime: input.endTime,
  });
  if (classOverlaps.length > 0) return { status: "class_overlap" };

  await warnAboutTeacherClash({
    teacherId: teacher.id,
    dateKey: input.date,
    startTime: input.startTime,
    endTime: input.endTime,
  });

  const { id } = await createScheduleRecord({
    branchCode,
    teacherId: teacher.id,
    teacherName: teacher.name,
    teacherCode: teacher.code,
    dateKey: input.date,
    subjectName: input.subjectName,
    targetClass: input.targetClass,
    meetingNumber: input.meetingNumber,
    startTime: input.startTime,
    endTime: input.endTime,
  });

  return { status: "created", scheduleId: id, teacherId: teacher.id, branchCode };
}

/** Semua atau tidak sama sekali. Cabang tiap jadwal mengikuti cabang gurunya (aturan yang sama dengan createSchedule). */
export async function createSchedulesBatch(
  actor: ScheduleActor,
  inputs: readonly ScheduleCreateInput[],
): Promise<CreateBatchOutcome> {
  const lookups = new Map<string, Awaited<ReturnType<typeof findTeacherByCodeOrName>>>();
  const resolved: ResolvedBatchRow[] = [];

  for (const [index, input] of inputs.entries()) {
    const cacheKey = input.teacher.trim().toUpperCase();
    const lookup =
      lookups.get(cacheKey) ??
      (await findTeacherByCodeOrName({
        keyword: input.teacher,
        branchFilter: buildBranchFilter(actor),
        allowNameMatch: false,
      }));
    lookups.set(cacheKey, lookup);

    if (lookup.status !== "found") {
      return rejectRow(index, lookup.status === "ambiguous" ? "teacher_ambiguous" : "teacher_not_found");
    }
    const teacher = toTeacherChange(lookup.teacher);
    if (teacher === null) return rejectRow(index, "teacher_without_code");

    resolved.push({ input, teacher, branchCode: lookup.teacher.branchCode });
  }

  const overlapRow = findOverlapInBatch(
    resolved.map(({ input, branchCode }) => ({
      branchCode,
      targetClass: input.targetClass,
      date: input.date,
      startTime: input.startTime,
      endTime: input.endTime,
    })),
  );
  if (overlapRow !== null) return rejectRow(overlapRow - 1, "overlap_in_batch");

  for (const [index, { input, teacher, branchCode }] of resolved.entries()) {
    const classOverlaps = await findOverlappingSchedules({
      scope: { branchCode, targetClass: input.targetClass },
      dayRange: timeUtil.getDayRange(input.date),
      startTime: input.startTime,
      endTime: input.endTime,
    });
    if (classOverlaps.length > 0) return rejectRow(index, "class_overlap");

    await warnAboutTeacherClash({
      teacherId: teacher.id,
      dateKey: input.date,
      startTime: input.startTime,
      endTime: input.endTime,
    });
  }

  const savedCount = await runInTransaction((session) =>
    createScheduleRecords(
      resolved.map(({ input, teacher, branchCode }) => ({
        branchCode,
        teacherId: teacher.id,
        teacherName: teacher.name,
        teacherCode: teacher.code,
        dateKey: input.date,
        subjectName: input.subjectName,
        targetClass: input.targetClass,
        meetingNumber: input.meetingNumber,
        startTime: input.startTime,
        endTime: input.endTime,
      })),
      session,
    ),
  );

  return { status: "created", savedCount, branchCodes: [...new Set(resolved.map(({ branchCode }) => branchCode))] };
}

async function resolveTeacherChange(
  actor: ScheduleActor,
  schedule: ScheduleRecord,
  keyword: string | undefined,
): Promise<TeacherResolution> {
  if (keyword === undefined) return { status: "resolved", teacher: null };

  const lookup = await findTeacherByCodeOrName({
    keyword,
    branchFilter: buildBranchFilter(actor),
    allowNameMatch: true,
  });
  if (lookup.status !== "found") {
    return { status: lookup.status === "ambiguous" ? "teacher_ambiguous" : "teacher_not_found" };
  }

  // Cabang jadwal bersifat tetap; guru pengganti harus berasal dari cabang yang sama.
  if (lookup.teacher.branchCode !== schedule.branchCode) {
    return { status: "teacher_branch_mismatch" };
  }
  if (lookup.teacher.id === schedule.teacherId) return { status: "resolved", teacher: null };

  const teacher = toTeacherChange(lookup.teacher);

  return teacher === null ? { status: "teacher_without_code" } : { status: "resolved", teacher };
}

export async function updateSchedule(
  actor: ScheduleActor,
  scheduleId: string,
  input: ScheduleUpdateInput,
): Promise<UpdateScheduleOutcome> {
  const schedule = await findScheduleById(scheduleId);
  if (schedule === null) return { status: "not_found" };
  if (!canManageSchedule(actor, schedule)) return { status: "denied" };

  const currentDateKey = timeUtil.getJakartaDateString(schedule.date);
  const requested = {
    dateKey: pickChange(input.date, currentDateKey),
    subjectName: pickChange(input.subjectName, schedule.subjectName),
    targetClass: pickChange(input.targetClass, schedule.targetClass),
    startTime: pickChange(input.startTime, schedule.startTime),
    endTime: pickChange(input.endTime, schedule.endTime),
  };

  const effectiveStart = input.startTime ?? schedule.startTime;
  const effectiveEnd = input.endTime ?? schedule.endTime;
  if (effectiveEnd <= effectiveStart) return { status: "invalid_time_range" };

  // Mengubah tanggal, mapel, atau kelas akan memutus kaitan dengan absensi yang sudah tercatat.
  const isProtectedChange =
    requested.dateKey !== undefined ||
    requested.subjectName !== undefined ||
    requested.targetClass !== undefined;
  if (isProtectedChange) {
    const sessionCount = await countSessionsOfSchedule(schedule.id);
    if (sessionCount > 0) return { status: "has_attendance", sessionCount };
  }

  const teacherResolution = await resolveTeacherChange(actor, schedule, input.teacher);
  if (teacherResolution.status !== "resolved") return { status: teacherResolution.status };
  const { teacher } = teacherResolution;

  const changes: ScheduleChanges = {
    ...(requested.dateKey !== undefined && { dateKey: requested.dateKey }),
    ...(requested.subjectName !== undefined && { subjectName: requested.subjectName }),
    ...(requested.targetClass !== undefined && { targetClass: requested.targetClass }),
    ...(requested.startTime !== undefined && { startTime: requested.startTime }),
    ...(requested.endTime !== undefined && { endTime: requested.endTime }),
    ...(teacher !== null && { teacher }),
  };
  if (Object.keys(changes).length === 0) return { status: "unchanged" };

  const isPlacementChanged =
    requested.dateKey !== undefined ||
    requested.targetClass !== undefined ||
    requested.startTime !== undefined ||
    requested.endTime !== undefined;

  if (isPlacementChanged) {
    const classOverlaps = await findOverlappingSchedules({
      scope: {
        branchCode: schedule.branchCode,
        targetClass: requested.targetClass ?? schedule.targetClass,
      },
      dayRange: timeUtil.getDayRange(requested.dateKey ?? currentDateKey),
      startTime: effectiveStart,
      endTime: effectiveEnd,
      excludeScheduleId: schedule.id,
    });
    if (classOverlaps.length > 0) return { status: "class_overlap" };
  }

  const wasUpdated = await updateScheduleRecord(schedule.id, schedule.branchCode, changes);

  return wasUpdated
    ? { status: "updated", changedFields: Object.keys(changes) }
    : { status: "not_found" };
}

export async function deleteSchedule(
  actor: ScheduleActor,
  scheduleId: string,
): Promise<DeleteScheduleOutcome> {
  const schedule = await findScheduleById(scheduleId);
  if (schedule === null) return { status: "not_found" };
  if (!canManageSchedule(actor, schedule)) return { status: "denied" };

  // Hanya sesi yang tertaut langsung. Rujukan dari fitur CBT belum diperiksa (lihat catatan rilis).
  const sessionCount = await countSessionsOfSchedule(schedule.id);
  if (sessionCount > 0) return { status: "has_attendance", sessionCount };

  const wasDeleted = await deleteScheduleRecord(schedule.id, schedule.branchCode);

  return wasDeleted ? { status: "deleted" } : { status: "not_found" };
}