/**
 * @fileoverview Mesin hitung absensi: menggabungkan riwayat sesi dengan jadwal yang sudah lewat
 * dan membuat baris "Alpa virtual" untuk siswa yang tidak punya catatan.
 *
 * Alpa virtual dibuat untuk (jadwal, siswa) HANYA bila semua syarat ini terpenuhi:
 * 1. Jadwal sudah berakhir (now > jam selesai, zona Jakarta) dan tanggal/jamnya valid.
 * 2. Siswa aktif, berada di kelas target, dan sudah terdaftar pada hari jadwal itu.
 * 3. Tidak ada sesi kelas yang tertaut ke jadwal tersebut.
 * 4. Tidak ada sesi tanpa tautan (mis. absen manual admin, atau tautan ke jadwal yang sudah
 *    dihapus) dengan mapel dan tanggal yang sama.
 *
 * Fungsi ini murni: jam diberikan lewat parameter `now`.
 */

import { createLogger } from "@/core/observability/logger";
import {
  SESSION_STATUS,
  SESSION_TYPE,
} from "@/features/attendance/constants/attendance.const";
import { buildVirtualSessionId } from "@/features/attendance/services/virtual-session.service";
import { USER_STATUS } from "@/features/users/constants/users.const";
import { isDateKey } from "@/shared/utils/date-key.util";
import { timeUtil } from "@/shared/utils/time.util";

const logger = createLogger("attendance-calculator.service");

const UNUSABLE_OBJECT_TEXT = "[object Object]";

export type IdLike = string | { readonly toString: () => string };

export interface CalculatorStudent {
  readonly _id: IdLike;
  readonly name: string;
  readonly studentClass?: string | undefined;
  /** Siswa tidak aktif tidak mendapat Alpa. Kosong = dianggap aktif. */
  readonly status?: string | undefined;
  /** Tanggal terdaftar (User.createdAt). Alpa tidak dibuat untuk jadwal sebelum hari ini. Kosong = tanpa batas. */
  readonly createdAt?: string | Date | undefined;
  /** Bila ada di siswa DAN jadwal, harus sama (mencegah Alpa lintas cabang untuk super admin). */
  readonly branchCode?: string | undefined;
}

export interface CalculatorSchedule {
  readonly _id: IdLike;
  readonly date: string | Date;
  readonly startTime: string;
  readonly endTime: string;
  readonly subjectName: string;
  readonly targetClass: string;
  /** Bila ada di siswa DAN jadwal, harus sama (mencegah Alpa lintas cabang untuk super admin). */
  readonly branchCode?: string | undefined;
}

export interface CalculatorSession {
  readonly _id: IdLike;
  readonly isVirtual?: boolean | undefined;
  readonly sessionType: string;
  readonly subjectName?: string | null | undefined;
  readonly studentId?: CalculatorStudent | IdLike | null | undefined;
  readonly scheduleId?: IdLike | null | undefined;
  readonly startTime: string | Date;
  readonly status: string;
  readonly lateMinutes?: number | undefined;
  readonly extraConsulMinutes?: number | undefined;
}

export type ScheduleSkipReason = "INVALID_ID" | "INVALID_DATE" | "INVALID_TIME";

export interface SkippedSchedule {
  readonly scheduleId: string;
  readonly reason: ScheduleSkipReason;
}

export interface AttendanceComputation {
  readonly records: readonly CalculatorSession[];
  readonly skippedSchedules: readonly SkippedSchedule[];
}

export interface ProcessedScheduleItem {
  readonly item: CalculatorSchedule;
  readonly relatedSession: CalculatorSession | null;
  readonly isExpired: boolean;
}

export interface CategorizedSchedules {
  readonly activeSchedules: ProcessedScheduleItem[];
  readonly completedSchedules: ProcessedScheduleItem[];
  /** Jadwal dengan jam akhir tidak valid: tetap ditampilkan sebagai aktif, tetapi perlu diperbaiki datanya. */
  readonly invalidScheduleIds: string[];
}

interface PrioritizedSession {
  readonly status: string;
  readonly startTime: string | Date;
}

interface AttendedIndex {
  readonly scheduleKeys: ReadonlySet<string>;
  readonly fallbackKeys: ReadonlySet<string>;
}

type ScheduleOutcome =
  | { readonly kind: "records"; readonly records: readonly CalculatorSession[] }
  | { readonly kind: "skipped"; readonly skipped: SkippedSchedule };

// ---------------------------------------------------------------------------
// Helper murni
// ---------------------------------------------------------------------------

function toIdString(reference: unknown): string | null {
  if (typeof reference === "string") return reference === "" ? null : reference;
  if (typeof reference !== "object" || reference === null) return null;

  const identifier =
    "_id" in reference && reference._id !== undefined && reference._id !== null
      ? reference._id
      : reference;
  const text = typeof identifier === "string" ? identifier : String(identifier);

  return text === "" || text === UNUSABLE_OBJECT_TEXT ? null : text;
}

function collectIds(
  references: readonly { readonly _id: IdLike }[],
): ReadonlySet<string> {
  return new Set(
    references.flatMap(({ _id }) => {
      const id = toIdString(_id);
      return id === null ? [] : [id];
    }),
  );
}

function normalizeSubject(subject: string | null | undefined): string {
  return (subject ?? "").toLowerCase().trim();
}

function buildScheduleKey(studentId: string, scheduleId: string): string {
  return `${studentId}|${scheduleId}`;
}

function buildFallbackKey(studentId: string, subject: string | null | undefined, dateKey: string): string {
  return `${studentId}|${normalizeSubject(subject)}|${dateKey}`;
}

function buildSubjectDayKey(subject: string | null | undefined, dateKey: string): string {
  return `${normalizeSubject(subject)}|${dateKey}`;
}

function toTimestamp(value: string | Date): number {
  const timestamp = new Date(value).getTime();

  return Number.isNaN(timestamp) ? Number.NEGATIVE_INFINITY : timestamp;
}

function compareNumbers(first: number, second: number): number {
  if (first === second) return 0;

  return first < second ? -1 : 1;
}

function rankSessionStatus(status: string): number {
  if (status === SESSION_STATUS.COMPLETED.id) return 2;
  if (status === SESSION_STATUS.ONGOING.id) return 1;

  return 0;
}

/** Urut naik menurut prioritas: sesi selesai menang atas sesi berjalan, lalu yang terbaru. */
export function compareSessionPriority(
  first: PrioritizedSession,
  second: PrioritizedSession,
): number {
  const statusDifference = rankSessionStatus(first.status) - rankSessionStatus(second.status);

  return statusDifference !== 0
    ? statusDifference
    : compareNumbers(toTimestamp(first.startTime), toTimestamp(second.startTime));
}

/** Sesi dianggap "tertaut" hanya bila `scheduleId`-nya ada di himpunan jadwal yang sedang dihitung. */
function isLinkedToKnownSchedule(
  session: CalculatorSession,
  knownScheduleIds: ReadonlySet<string>,
): boolean {
  const scheduleId = toIdString(session.scheduleId);

  return scheduleId !== null && knownScheduleIds.has(scheduleId);
}

function isEligibleStudent(student: CalculatorStudent, scheduleDateKey: string): boolean {
  if (student.status === USER_STATUS.INACTIVE) return false;
  if (student.createdAt === undefined) return true;

  const enrolledDateKey = timeUtil.getJakartaDateString(student.createdAt);

  return enrolledDateKey === "" || scheduleDateKey >= enrolledDateKey;
}

function isOtherBranch(schedule: CalculatorSchedule, student: CalculatorStudent): boolean {
  return Boolean(schedule.branchCode) && Boolean(student.branchCode) && schedule.branchCode !== student.branchCode;
}

function groupStudentsByClass(
  students: readonly CalculatorStudent[],
): ReadonlyMap<string, readonly CalculatorStudent[]> {
  const groups = new Map<string, CalculatorStudent[]>();

  for (const student of students) {
    const className = student.studentClass ?? "";
    const group = groups.get(className);

    if (group) group.push(student);
    else groups.set(className, [student]);
  }

  return groups;
}

function indexAttendedSessions(
  classSessions: readonly CalculatorSession[],
  knownScheduleIds: ReadonlySet<string>,
): AttendedIndex {
  const entries = classSessions.flatMap((session) => {
    const studentId = toIdString(session.studentId);
    if (studentId === null) return [];

    const scheduleId = toIdString(session.scheduleId);
    const dateKey = timeUtil.getJakartaDateString(session.startTime);

    return [
      {
        scheduleKey: scheduleId === null ? null : buildScheduleKey(studentId, scheduleId),
        fallbackKey: isLinkedToKnownSchedule(session, knownScheduleIds)
          ? null
          : buildFallbackKey(studentId, session.subjectName, dateKey),
      },
    ];
  });

  return {
    scheduleKeys: new Set(entries.flatMap(({ scheduleKey }) => (scheduleKey === null ? [] : [scheduleKey]))),
    fallbackKeys: new Set(entries.flatMap(({ fallbackKey }) => (fallbackKey === null ? [] : [fallbackKey]))),
  };
}

function skipSchedule(scheduleId: string, reason: ScheduleSkipReason): ScheduleOutcome {
  return { kind: "skipped", skipped: { scheduleId, reason } };
}

function buildAlpaOutcome(
  schedule: CalculatorSchedule,
  targetStudents: readonly CalculatorStudent[],
  index: AttendedIndex,
  now: Date,
): ScheduleOutcome {
  const scheduleId = toIdString(schedule._id);
  if (scheduleId === null) return skipSchedule("", "INVALID_ID");

  const dateKey = timeUtil.getJakartaDateString(schedule.date);
  if (dateKey === "") return skipSchedule(scheduleId, "INVALID_DATE");

  const startsAt = timeUtil.buildJakartaDateTime(dateKey, schedule.startTime);
  const endsAt = timeUtil.buildJakartaDateTime(dateKey, schedule.endTime);
  if (startsAt === null || endsAt === null) return skipSchedule(scheduleId, "INVALID_TIME");

  if (now.getTime() <= endsAt.getTime()) return { kind: "records", records: [] };

  const records = targetStudents.flatMap((student): CalculatorSession[] => {
    if (isOtherBranch(schedule, student)) return [];

    const studentId = toIdString(student._id);
    if (studentId === null || !isEligibleStudent(student, dateKey)) return [];

    const hasAttended =
      index.scheduleKeys.has(buildScheduleKey(studentId, scheduleId)) ||
      index.fallbackKeys.has(buildFallbackKey(studentId, schedule.subjectName, dateKey));
    if (hasAttended) return [];

    return [
      {
        _id: buildVirtualSessionId(scheduleId, studentId),
        isVirtual: true,
        sessionType: SESSION_TYPE.CLASS,
        subjectName: schedule.subjectName,
        studentId: student,
        scheduleId: schedule._id,
        startTime: startsAt,
        status: SESSION_STATUS.ALPA.id,
        lateMinutes: 0,
        extraConsulMinutes: 0,
      },
    ];
  });

  return { kind: "records", records };
}

// ---------------------------------------------------------------------------
// API publik
// ---------------------------------------------------------------------------

export function computeAttendanceRecords(
  history: readonly CalculatorSession[],
  schedules: readonly CalculatorSchedule[],
  students: readonly CalculatorStudent[],
  now: Date,
): AttendanceComputation {
  const classSessions = history.filter((session) => session.sessionType === SESSION_TYPE.CLASS);
  const index = indexAttendedSessions(classSessions, collectIds(schedules));
  const studentsByClass = groupStudentsByClass(students);

  const outcomes = schedules.map((schedule) =>
    buildAlpaOutcome(schedule, studentsByClass.get(schedule.targetClass) ?? [], index, now),
  );

  const virtualRecords = outcomes.flatMap((outcome) =>
    outcome.kind === "records" ? outcome.records : [],
  );
  const skippedSchedules = outcomes.flatMap((outcome) =>
    outcome.kind === "skipped" ? [outcome.skipped] : [],
  );

  // Cap waktu dihitung sekali per baris (bukan di setiap perbandingan), terbaru lebih dulu.
  const records = [...classSessions, ...virtualRecords]
    .map((record) => ({ record, timestamp: toTimestamp(record.startTime) }))
    .sort((first, second) => compareNumbers(second.timestamp, first.timestamp))
    .map(({ record }) => record);

  return { records, skippedSchedules };
}

export function calculateCompleteAttendance(
  historyData: readonly CalculatorSession[] = [],
  scheduleData: readonly CalculatorSchedule[] = [],
  studentData: readonly CalculatorStudent[] = [],
  now: Date = new Date(),
): CalculatorSession[] {
  const { records, skippedSchedules } = computeAttendanceRecords(
    historyData,
    scheduleData,
    studentData,
    now,
  );

  if (skippedSchedules.length > 0) {
    logger.warn("Schedules with an invalid id, date, or time were skipped.", {
      skippedCount: skippedSchedules.length,
      skippedSchedules,
    });
  }

  return [...records];
}

export function categorizeStudentSchedules(
  schedules: readonly CalculatorSchedule[] = [],
  history: readonly CalculatorSession[] = [],
  periodStart: string,
  periodEnd: string,
  now: Date = new Date(),
): CategorizedSchedules {
  if (!isDateKey(periodStart) || !isDateKey(periodEnd)) {
    throw new RangeError("periodStart and periodEnd must be YYYY-MM-DD date keys.");
  }

  const knownScheduleIds = collectIds(schedules);
  const rankedSessions = history
    .filter((session) => session.sessionType === SESSION_TYPE.CLASS)
    .sort(compareSessionPriority);

  // Entri belakangan menimpa yang awal: sesi dengan prioritas tertinggi menang.
  const sessionByScheduleId = new Map(
    rankedSessions.flatMap((session) => {
      const scheduleId = toIdString(session.scheduleId);
      return scheduleId === null ? [] : [[scheduleId, session] as const];
    }),
  );
  const sessionBySubjectDay = new Map(
    rankedSessions.flatMap((session) =>
      isLinkedToKnownSchedule(session, knownScheduleIds)
        ? []
        : [
            [
              buildSubjectDayKey(session.subjectName, timeUtil.getJakartaDateString(session.startTime)),
              session,
            ] as const,
          ],
    ),
  );

  const processed = schedules.flatMap((schedule) => {
    const dateKey = timeUtil.getJakartaDateString(schedule.date);
    if (dateKey < periodStart || dateKey > periodEnd) return [];

    const scheduleId = toIdString(schedule._id) ?? "";
    const relatedSession =
      (scheduleId === "" ? undefined : sessionByScheduleId.get(scheduleId)) ??
      sessionBySubjectDay.get(buildSubjectDayKey(schedule.subjectName, dateKey)) ??
      null;

    const endsAt = timeUtil.buildJakartaDateTime(dateKey, schedule.endTime);
    const entry: ProcessedScheduleItem = {
      item: schedule,
      relatedSession,
      isExpired: endsAt !== null && now.getTime() > endsAt.getTime(),
    };

    return [{ entry, scheduleId, hasInvalidEndTime: endsAt === null }];
  });

  const isFinished = ({ isExpired, relatedSession }: ProcessedScheduleItem): boolean =>
    isExpired || relatedSession?.status === SESSION_STATUS.COMPLETED.id;

  return {
    activeSchedules: processed.map(({ entry }) => entry).filter((entry) => !isFinished(entry)),
    completedSchedules: processed.map(({ entry }) => entry).filter(isFinished),
    invalidScheduleIds: processed
      .filter(({ hasInvalidEndTime }) => hasInvalidEndTime)
      .map(({ scheduleId }) => scheduleId),
  };
}

/** @deprecated Gunakan named export di atas. Dihapus setelah semua pemanggil dimigrasi. */
export const attendanceCalculatorService = {
  calculateCompleteAttendance,
  categorizeStudentSchedules,
} as const;