import type { ConsultationStatsDTO } from "@/features/dashboard/types/dashboard.type";

const MILLISECONDS_PER_MINUTE = 60_000;

interface ConsultationTiming {
  readonly startTime: Date;
  readonly endTime: Date | null;
  readonly extraConsulMinutes: number;
}

/** Menit penuh sesi (belum selesai = 0, tidak pernah negatif) ditambah menit tambahan. */
export function calculateConsultationMinutes(row: ConsultationTiming): number {
  const endMilliseconds = row.endTime?.getTime() ?? row.startTime.getTime();
  const sessionMinutes = Math.max(
    0,
    Math.floor((endMilliseconds - row.startTime.getTime()) / MILLISECONDS_PER_MINUTE),
  );

  return sessionMinutes + Math.max(0, row.extraConsulMinutes);
}

export function summarizeConsultations(rows: readonly ConsultationTiming[]): ConsultationStatsDTO {
  return {
    totalSessions: rows.length,
    totalMinutes: rows.reduce((total, row) => total + calculateConsultationMinutes(row), 0),
  };
}