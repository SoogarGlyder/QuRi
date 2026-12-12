// cbt/utils/exam-timer.util.ts
import { EXAM_UI } from "@/features/cbt/constants/exam-ui.const";

const MS_PER_SECOND = 1_000;
const SECONDS_PER_MINUTE = 60;

/** Sisa detik dari tenggat absolut (dibulatkan ke atas, tidak pernah negatif). */
export function secondsUntil(deadlineMs: number, nowMs: number): number {
  return Math.max(0, Math.ceil((deadlineMs - nowMs) / MS_PER_SECOND));
}

export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const pad = (value: number): string => String(value).padStart(2, "0");

  return `${pad(Math.floor(safe / SECONDS_PER_MINUTE))}:${pad(safe % SECONDS_PER_MINUTE)}`;
}

/** Pesan untuk pembaca layar hanya pada titik waktu tertentu (bukan tiap detik). */
export function describeTimeWarning(secondsLeft: number): string | null {
  if (!(EXAM_UI.WARN_AT_SECONDS as readonly number[]).includes(secondsLeft)) return null;

  return secondsLeft >= SECONDS_PER_MINUTE
    ? `Sisa waktu ${secondsLeft / SECONDS_PER_MINUTE} menit.`
    : `Sisa waktu ${secondsLeft} detik.`;
}