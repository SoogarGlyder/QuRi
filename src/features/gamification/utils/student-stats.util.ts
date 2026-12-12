// gamification/utils/student-stats.util.ts
import { SESSION_STATUS, SESSION_TYPE } from "@/features/attendance/constants/attendance.const";
import { determineRankTitle } from "@/features/gamification/services/leaderboard-ranking.service";
import { minutesBetween } from "@/shared/utils/display-date.util";
import { timeUtil } from "@/shared/utils/time.util";

const MINUTES_PER_HOUR = 60;
const DEFAULT_SUBJECT = "Umum";
const EMPTY_SUBJECT = "-";
const FULL_PERCENTAGE = 100;

/** Tangga target bulanan: target = anak tangga pertama di atas capaian, atau yang tertinggi. */
export const MONTHLY_TARGET_LADDER = {
  COUNSELING_HOURS: [5, 10, 20, 30, 50],
  STREAK_DAYS: [3, 7, 14, 30],
} as const;

export interface StatsHistoryItem {
  readonly sessionType: string;
  readonly status: string;
  readonly startTime: string;
  readonly endTime?: string | null | undefined;
  readonly subjectName?: string | null | undefined;
  readonly extraConsulMinutes?: number | undefined;
}

export interface StatsScheduleItem {
  readonly date: string;
  readonly targetClass: string;
}

export interface MonthlyStats {
  readonly counselingHours: number;
  readonly remainingMinutes: number;
  readonly attendancePercentage: number;
  readonly attendedClassesCount: number;
  readonly mandatorySchedulesThisMonth: number;
  readonly mostAmbitiousSubject: string;
  readonly rankTitle: string;
}

export interface TargetProgress {
  readonly progress: number;
  readonly target: number;
  readonly percentage: number;
}

function monthKeyOf(value: string): string {
  return timeUtil.getJakartaDateString(value).slice(0, 7);
}

/**
 * Bulan kalender (zona Jakarta) dari `now`. Waktu belajar = durasi konsultasi selesai + menit tambahan kelas.
 * Catatan: klasemen mengurangi menit terlambat, di sini tidak (ini lama belajar, bukan poin).
 * Streak tidak dihitung di sini: milik server.
 */
export function calculateMonthlyStats(input: {
  readonly history: readonly StatsHistoryItem[];
  readonly schedule: readonly StatsScheduleItem[];
  readonly studentClass: string | null;
  readonly now: Date;
}): MonthlyStats {
  const currentMonth = timeUtil.getJakartaDateString(input.now).slice(0, 7);
  const today = timeUtil.getJakartaDateString(input.now);

  const completed = input.history.filter(
    (entry) => entry.status === SESSION_STATUS.COMPLETED.id && monthKeyOf(entry.startTime) === currentMonth,
  );
  const consultations = completed.filter(({ sessionType, endTime }) => sessionType === SESSION_TYPE.CONSULTATION && endTime);
  const classes = completed.filter(({ sessionType }) => sessionType === SESSION_TYPE.CLASS);

  const studyMinutes =
    consultations.reduce((total, entry) => total + minutesBetween(entry.startTime, entry.endTime), 0) +
    classes.reduce((total, entry) => total + Math.max(0, entry.extraConsulMinutes ?? 0), 0);

  const subjectCounts = consultations.reduce<Readonly<Record<string, number>>>((counts, entry) => {
    const subject = entry.subjectName || DEFAULT_SUBJECT;

    return { ...counts, [subject]: (counts[subject] ?? 0) + 1 };
  }, {});
  const mostAmbitiousSubject =
    Object.entries(subjectCounts).sort(([nameA, countA], [nameB, countB]) => countB - countA || nameA.localeCompare(nameB))[0]?.[0] ??
    EMPTY_SUBJECT;

  const mandatory = input.schedule.filter(
    (item) =>
      item.targetClass === input.studentClass &&
      monthKeyOf(item.date) === currentMonth &&
      timeUtil.getJakartaDateString(item.date) <= today,
  ).length;

  const counselingHours = Math.floor(studyMinutes / MINUTES_PER_HOUR);

  return {
    counselingHours,
    remainingMinutes: studyMinutes % MINUTES_PER_HOUR,
    attendancePercentage:
      mandatory > 0 ? Math.min(FULL_PERCENTAGE, Math.round((classes.length / mandatory) * FULL_PERCENTAGE)) : FULL_PERCENTAGE,
    attendedClassesCount: classes.length,
    mandatorySchedulesThisMonth: mandatory,
    mostAmbitiousSubject,
    rankTitle: determineRankTitle(counselingHours),
  };
}

export function pickTarget(value: number, ladder: readonly number[]): number {
  return ladder.find((step) => step > value) ?? ladder.at(-1) ?? 1;
}

export function buildTargetProgress(value: number, ladder: readonly number[]): TargetProgress {
  const target = pickTarget(value, ladder);
  const progress = Math.min(Math.max(0, value), target);

  return { progress, target, percentage: Math.round((progress / target) * FULL_PERCENTAGE) };
}