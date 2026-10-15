import { ATTENDANCE_CONFIG } from "@/features/attendance/constants/attendance.const";
import { GAMIFICATION } from "@/features/gamification/constants/gamification.const";

const MS_PER_MINUTE = 60_000;
const MIN_MINUTES_FOR_PER_BLOCK_EXP = 0;

export type ScanWindow = "open" | "too_early" | "ended";

export interface ConsultationCredit {
  readonly countedMinutes: number;
  readonly wasDurationCapped: boolean;
  readonly grantedExp: number;
  readonly wasExpCapped: boolean;
}

export function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * MS_PER_MINUTE);
}

export function calculateElapsedMinutes(from: Date, to: Date): number {
  return Math.max(MIN_MINUTES_FOR_PER_BLOCK_EXP, Math.floor((to.getTime() - from.getTime()) / MS_PER_MINUTE));
}

export function calculateLateMinutes(startsAt: Date, now: Date): number {
  return calculateElapsedMinutes(startsAt, now);
}

/** Scan dibuka WINDOW_SCAN_IN_MINUTES sebelum kelas mulai dan ditutup saat kelas berakhir. */
export function evaluateScanWindow(now: Date, startsAt: Date, endsAt: Date): ScanWindow {
  const opensAtMs = addMinutes(startsAt, -ATTENDANCE_CONFIG.WINDOW_SCAN_IN_MINUTES).getTime();

  if (now.getTime() < opensAtMs) return "too_early";
  if (now.getTime() > endsAt.getTime()) return "ended";
  return "open";
}

export function calculateConsultationExp(minutes: number): number {
  return (
    GAMIFICATION.EXP.BASE_CONSULTATION +
    Math.floor(minutes / 30) * GAMIFICATION.EXP.CONSULTATION_PER_30M
  );
}

/** Durasi dibatasi per sesi, EXP dibatasi per hari. */
export function resolveConsultationCredit(input: {
  readonly elapsedMinutes: number;
  readonly expEarnedToday: number;
}): ConsultationCredit {
  const countedMinutes = Math.min(
    input.elapsedMinutes,
    ATTENDANCE_CONFIG.MAX_CONSULTATION_MINUTES,
  );
  const rawExp = calculateConsultationExp(countedMinutes);
  const remainingDailyExp = Math.max(
    0,
    ATTENDANCE_CONFIG.MAX_CONSULTATION_EXP_PER_DAY - input.expEarnedToday,
  );
  const grantedExp = Math.min(rawExp, remainingDailyExp);

  return {
    countedMinutes,
    wasDurationCapped: input.elapsedMinutes > ATTENDANCE_CONFIG.MAX_CONSULTATION_MINUTES,
    grantedExp,
    wasExpCapped: grantedExp < rawExp,
  };
}