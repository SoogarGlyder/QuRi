// attendance/utils/consultation-records.util.ts
import { SESSION_STATUS, SESSION_TYPE } from "@/features/attendance/constants/attendance.const";
import type { StudySessionEntry } from "@/features/dashboard";
import { formatMonthYear, minutesBetween } from "@/shared/utils/display-date.util";
import { timeUtil } from "@/shared/utils/time.util";

const DEFAULT_SUBJECT = "Umum";
const MS_PER_MINUTE = 60_000;
const MINUTES_PER_HOUR = 60;

/** Nilai filter pendamping untuk "Belajar Mandiri". */
export const INDEPENDENT_FILTER = "__independent__";

type HistoryInput = Pick<
  StudySessionEntry,
  "_id" | "sessionType" | "status" | "subjectName" | "startTime" | "endTime" | "companionTeacherId" | "extraConsulMinutes"
>;

export interface ConsultationRecord {
  readonly id: string;
  readonly subjectName: string;
  /** Konsultasi tambahan yang dibentuk dari menit tambahan sebuah kelas (bukan sesi konsultasi sungguhan). */
  readonly isExtra: boolean;
  readonly status: string;
  readonly startTime: string;
  readonly endTime: string | null;
  readonly hasCompanion: boolean;
  readonly companionName: string | null;
  readonly companionCode: string | null;
}

export interface ConsultationFilters {
  readonly month: string;
  readonly subject: string;
  readonly teacher: string;
}

export const EMPTY_FILTERS: ConsultationFilters = { month: "", subject: "", teacher: "" };

function readCompanion(companion: HistoryInput["companionTeacherId"]): Pick<ConsultationRecord, "hasCompanion" | "companionName" | "companionCode"> {
  if (companion === null || companion === undefined) return { hasCompanion: false, companionName: null, companionCode: null };
  if (typeof companion === "string") return { hasCompanion: true, companionName: null, companionCode: null };

  return { hasCompanion: true, companionName: companion.name ?? null, companionCode: companion.teacherCode ?? null };
}

/** Konsultasi sungguhan ditambah baris "tambahan" dari kelas yang punya menit tambahan, terbaru lebih dulu. */
export function buildConsultationRecords(history: readonly HistoryInput[]): readonly ConsultationRecord[] {
  const real = history
    .filter(({ sessionType }) => sessionType === SESSION_TYPE.CONSULTATION)
    .map((entry): ConsultationRecord => ({
      id: entry._id,
      subjectName: entry.subjectName || DEFAULT_SUBJECT,
      isExtra: false,
      status: entry.status,
      startTime: entry.startTime,
      endTime: entry.endTime ?? null,
      ...readCompanion(entry.companionTeacherId),
    }));

  const extra = history.flatMap((entry): ConsultationRecord[] => {
    const minutes = entry.extraConsulMinutes ?? 0;
    if (entry.sessionType !== SESSION_TYPE.CLASS || minutes <= 0 || !entry.endTime) return [];

    return [
      {
        id: `${entry._id}:extra`,
        subjectName: entry.subjectName || DEFAULT_SUBJECT,
        isExtra: true,
        status: entry.status,
        startTime: new Date(new Date(entry.endTime).getTime() - minutes * MS_PER_MINUTE).toISOString(),
        endTime: entry.endTime,
        hasCompanion: false,
        companionName: null,
        companionCode: null,
      },
    ];
  });

  return [...real, ...extra].sort((first, second) => Date.parse(second.startTime) - Date.parse(first.startTime));
}

/** Kunci bulan "YYYY-MM" (zona Jakarta). */
export function monthKeyOf(record: Pick<ConsultationRecord, "startTime">): string {
  return timeUtil.getJakartaDateString(record.startTime).slice(0, 7);
}

export function filterConsultationRecords(
  records: readonly ConsultationRecord[],
  filters: ConsultationFilters,
): readonly ConsultationRecord[] {
  return records.filter((record) => {
    if (filters.month !== "" && monthKeyOf(record) !== filters.month) return false;
    if (filters.subject !== "" && record.subjectName !== filters.subject) return false;
    if (filters.teacher === INDEPENDENT_FILTER) return !record.hasCompanion;

    return filters.teacher === "" || record.companionName === filters.teacher;
  });
}

export interface FilterOptions {
  readonly months: readonly { readonly value: string; readonly label: string }[];
  readonly subjects: readonly string[];
  readonly teachers: readonly string[];
}

export function listFilterOptions(records: readonly ConsultationRecord[]): FilterOptions {
  const months = [...new Map(records.map((record) => [monthKeyOf(record), record.startTime] as const))]
    .sort(([keyA], [keyB]) => keyB.localeCompare(keyA))
    .map(([value, startTime]) => ({ value, label: formatMonthYear(startTime) }));

  return {
    months,
    subjects: [...new Set(records.map(({ subjectName }) => subjectName))].sort(),
    teachers: [...new Set(records.flatMap(({ companionName }) => (companionName === null ? [] : [companionName])))].sort(),
  };
}

export interface RecordsSummary {
  readonly hours: number;
  readonly minutes: number;
  readonly totalSessions: number;
}

export function summarizeRecords(records: readonly ConsultationRecord[]): RecordsSummary {
  const finished = records.filter((record) => record.status === SESSION_STATUS.COMPLETED.id && record.endTime !== null);
  const totalMinutes = finished.reduce((total, record) => total + minutesBetween(record.startTime, record.endTime), 0);

  return { hours: Math.floor(totalMinutes / MINUTES_PER_HOUR), minutes: totalMinutes % MINUTES_PER_HOUR, totalSessions: finished.length };
}