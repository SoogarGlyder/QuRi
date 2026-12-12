// class/AttendanceBadge.tsx
"use client";

import { Check, RefreshCw, Timer, TriangleAlert, X } from "lucide-react";

import { PILL } from "@/components/ui/card-styles";
import { SESSION_STATUS } from "@/features/attendance/constants/attendance.const";

export interface AttendanceSessionLike {
  readonly status: string;
  readonly lateMinutes?: number | undefined;
  readonly extraConsulMinutes?: number | undefined;
}

const NEGATIVE_STATUSES: readonly string[] = [
  SESSION_STATUS.ABSENT.id,
  SESSION_STATUS.ALPA.id,
  SESSION_STATUS.SICK.id,
  SESSION_STATUS.EXCUSED.id,
  SESSION_STATUS.PENALTY.id,
];
const BADGE = `${PILL} inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[8px] border-[3px] px-3 py-1.5 text-[11px] tracking-wide shadow-brutal-sm`;

function labelOf(status: string): string {
  return Object.values(SESSION_STATUS).find((entry) => entry.id === status)?.label ?? status;
}

interface AttendanceBadgeProps {
  /** `null`: kelas sudah berakhir dan tidak ada catatan, artinya alpa. */
  readonly relatedSession: AttendanceSessionLike | null;
}

export default function AttendanceBadge({ relatedSession }: AttendanceBadgeProps) {
  if (relatedSession === null) {
    return <span className={`${BADGE} bg-brutal-red text-white`}><X size={14} aria-hidden="true" /> {SESSION_STATUS.ALPA.label}</span>;
  }

  if (NEGATIVE_STATUSES.includes(relatedSession.status)) {
    return <span className={`${BADGE} bg-brutal-red text-white`}><X size={14} aria-hidden="true" /> {labelOf(relatedSession.status)}</span>;
  }

  if (relatedSession.status === SESSION_STATUS.COMPLETED.id) {
    const late = relatedSession.lateMinutes ?? 0;
    const extra = relatedSession.extraConsulMinutes ?? 0;

    return (
      <div className="flex flex-wrap gap-2">
        <span className={`${BADGE} bg-green-400 text-brutal-black`}><Check size={14} aria-hidden="true" /> Hadir</span>
        {late > 0 ? <span className={`${BADGE} bg-orange-500 text-white`}><TriangleAlert size={14} aria-hidden="true" /> Telat {late}m</span> : null}
        {extra > 0 ? <span className={`${BADGE} bg-purple-500 text-white`}><Timer size={14} aria-hidden="true" /> +{extra}m Extra</span> : null}
      </div>
    );
  }

  return (
    <span className={`${BADGE} bg-blue-400 text-brutal-black`}>
      <RefreshCw className="motion-safe:animate-spin" size={14} aria-hidden="true" /> Sedang Kelas
    </span>
  );
}