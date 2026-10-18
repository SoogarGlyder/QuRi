import type { ClassSessionRow } from "@/features/attendance";
import { PAYROLL_PENDING_STATUS } from "@/features/report/constants/report.const";
import type { PayrollClassDTO, SkippedPayrollSchedule } from "@/features/report/types/report.type";
import type { ScheduleRecord } from "@/features/schedule";
import { SESSION_STATUS } from "@/features/attendance/constants/attendance.const";
import { timeUtil } from "@/shared/utils/time.util";

export interface PayrollSchedule {
  readonly id: string;
  readonly targetClass: string;
  readonly subjectName: string;
  /** Tanggal jadwal ("YYYY-MM-DD", zona Jakarta). */
  readonly dateKey: string;
}

export type PayrollSession = ClassSessionRow & { readonly studentClass: string | null };

export interface ExtraSessionMatch {
  readonly session: PayrollSession;
  readonly scheduleId: string;
}

export interface ExtraClassResult {
  readonly extraBySchedule: ReadonlyMap<string, number>;
  readonly extraSessions: readonly ExtraSessionMatch[];
}

export type PayrollScheduleSource = Pick<
  ScheduleRecord,
  | "id" | "targetClass" | "date" | "subjectName" | "meetingNumber" | "teacherId"
  | "teacherName" | "teacherCode" | "startTime" | "endTime" | "chapter" | "subChapter"
>;

function normalizeSubject(subject: string | null): string {
  return (subject ?? "").trim().toLowerCase();
}

function buildUnlinkedKey(dateKey: string, subject: string | null, studentClass: string): string {
  return `${dateKey}|${normalizeSubject(subject)}|${studentClass}`;
}

function groupBy<T>(
  items: readonly T[],
  getKey: (item: T) => string | null,
): ReadonlyMap<string, readonly T[]> {
  const groups = new Map<string, T[]>();

  for (const item of items) {
    const key = getKey(item);
    if (key === null) continue;

    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }

  return groups;
}

/**
 * Menit kelas tambahan per jadwal = menit tambahan TERBESAR di antara sesi yang cocok.
 * Sesi tertaut dicocokkan lewat scheduleId; sesi tanpa tautan (data lama) lewat tanggal Jakarta,
 * mapel (tanpa membedakan huruf besar-kecil), dan kelas siswa. Sesi tanpa jam selesai diabaikan.
 */
export function calculateExtraClass(
  schedules: readonly PayrollSchedule[],
  sessions: readonly PayrollSession[],
): ExtraClassResult {
  const finishedSessions = sessions.filter(({ endTime }) => endTime !== null);
  const linked = groupBy(finishedSessions, ({ scheduleId }) => scheduleId);
  const unlinked = groupBy(
    finishedSessions.filter(({ scheduleId }) => scheduleId === null),
    ({ studentClass, subjectName, startTime }) =>
      studentClass === null
        ? null
        : buildUnlinkedKey(timeUtil.getJakartaDateString(startTime), subjectName, studentClass),
  );

  const matches = schedules.map((schedule) => ({
    schedule,
    sessions: [
      ...(linked.get(schedule.id) ?? []),
      ...(unlinked.get(buildUnlinkedKey(schedule.dateKey, schedule.subjectName, schedule.targetClass)) ?? []),
    ],
  }));

  const extraSessionById = new Map(
    matches.flatMap(({ schedule, sessions: matched }) =>
      matched
        .filter(({ extraConsulMinutes }) => extraConsulMinutes > 0)
        .map((session) => [session.id, { session, scheduleId: schedule.id }] as const),
    ),
  );

  return {
    extraBySchedule: new Map(
      matches.map(({ schedule, sessions: matched }) => [
        schedule.id,
        matched.reduce((maximum, { extraConsulMinutes }) => Math.max(maximum, extraConsulMinutes), 0),
      ]),
    ),
    extraSessions: [...extraSessionById.values()].sort(
      (first, second) => first.session.startTime.getTime() - second.session.startTime.getTime(),
    ),
  };
}

/** Jadwal berjam tidak valid dilewati dan dilaporkan, bukan menggagalkan seluruh rekap. */
export function buildPayrollClasses(
  schedules: readonly PayrollScheduleSource[],
  extraBySchedule: ReadonlyMap<string, number>,
): { readonly classes: readonly PayrollClassDTO[]; readonly skipped: readonly SkippedPayrollSchedule[] } {
  const results = schedules.map((schedule) => {
    const dateKey = timeUtil.getJakartaDateString(schedule.date);
    const startsAt = timeUtil.buildJakartaDateTime(dateKey, schedule.startTime);
    const endsAt = timeUtil.buildJakartaDateTime(dateKey, schedule.endTime);

    if (startsAt === null || endsAt === null) {
      return { kind: "skipped" as const, skipped: { scheduleId: schedule.id, reason: "INVALID_TIME" as const } };
    }

    const isCompleted = schedule.chapter !== null && schedule.chapter.trim() !== "";
    const entry: PayrollClassDTO = {
      _id: schedule.id,
      targetClass: schedule.targetClass,
      date: schedule.date.toISOString(),
      subjectName: schedule.subjectName,
      meetingNumber: schedule.meetingNumber,
      teacherId: schedule.teacherId,
      teacherName: schedule.teacherName,
      teacherCode: schedule.teacherCode,
      chapter: schedule.chapter,
      subChapter: schedule.subChapter,
      status: isCompleted ? SESSION_STATUS.COMPLETED.id : PAYROLL_PENDING_STATUS,
      startTime: startsAt.toISOString(),
      endTime: isCompleted ? endsAt.toISOString() : null,
      extraMinutes: extraBySchedule.get(schedule.id) ?? 0,
    };

    return { kind: "class" as const, entry };
  });

  return {
    classes: results.flatMap((result) => (result.kind === "class" ? [result.entry] : [])),
    skipped: results.flatMap((result) => (result.kind === "skipped" ? [result.skipped] : [])),
  };
}