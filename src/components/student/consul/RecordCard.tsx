// consul/RecordCard.tsx
"use client";

import { ChevronDown, ChevronUp, Skull } from "lucide-react";
import { useId } from "react";

import { PILL } from "@/components/ui/card-styles";
import { SESSION_STATUS } from "@/features/attendance/constants/attendance.const";
import type { ConsultationRecord } from "@/features/attendance/utils/consultation-records.util";
import { formatClock, formatFullDate, minutesBetween } from "@/shared/utils/display-date.util";

interface RecordCardProps {
  readonly record: ConsultationRecord;
  readonly isOpen: boolean;
  readonly onToggle: (id: string) => void;
}

const DETAIL_ROW = "flex justify-between rounded-xl border-[3px] border-brutal-black p-3 text-[13px] font-black uppercase text-brutal-black shadow-brutal-sm";

function companionLabel(record: ConsultationRecord): string {
  if (!record.hasCompanion) return "Belajar Mandiri";

  return record.companionName ?? record.companionCode ?? "Pengajar";
}

export default function RecordCard({ record, isOpen, onToggle }: RecordCardProps) {
  const detailId = useId();
  const isCompleted = record.status === SESSION_STATUS.COMPLETED.id;
  const isPenalty = record.status === SESSION_STATUS.PENALTY.id;
  const isOngoing = record.status === SESSION_STATUS.ONGOING.id;
  const endBackground = isCompleted ? "bg-green-100" : isPenalty ? "bg-red-200" : "bg-yellow-100";

  return (
    <div className="relative z-10 rounded-2xl border-[3px] border-brutal-black bg-brutal-light shadow-brutal transition-all duration-100 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-brutal-red-lg">
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={detailId}
        onClick={() => onToggle(record.id)}
        className="flex w-full cursor-pointer flex-col p-5 text-left focus-visible:outline-4 focus-visible:outline-blue-400"
      >
        <span className="flex w-full items-center justify-between">
          <span className={`${PILL} bg-brutal-yellow text-brutal-black`}>{formatFullDate(record.startTime)}</span>
          {isPenalty ? (
            <span className={`${PILL} flex items-center gap-1.5 border-brutal-red bg-brutal-black text-[11px] text-brutal-red`}><Skull size={14} aria-hidden="true" /> Pinalti</span>
          ) : !isCompleted ? (
            <span className={`${PILL} bg-brutal-yellow text-[11px] text-brutal-black`}>{isOngoing ? "Sedang Berjalan" : record.status}</span>
          ) : record.endTime ? (
            <span className={`${PILL} border-brutal-blue bg-white text-[11px] text-brutal-blue`}>{minutesBetween(record.startTime, record.endTime)} menit</span>
          ) : null}
        </span>

        <span className="mt-3 flex w-full items-center justify-between">
          <span className="m-0 text-xl font-black uppercase tracking-tight text-brutal-black">
            {record.subjectName}{record.isExtra ? " (Extra)" : ""}
          </span>
          {isOpen ? <ChevronUp size={18} aria-hidden="true" /> : <ChevronDown size={18} aria-hidden="true" />}
        </span>
      </button>

      {isOpen ? (
        <div id={detailId} className="mx-5 mb-5 flex origin-top flex-col gap-2 border-t-[3px] border-dashed border-brutal-black pt-4">
          <div className={`${DETAIL_ROW} bg-slate-100`}>
            <span>Pendamping</span>
            <span className={record.hasCompanion ? "text-brutal-blue" : "text-slate-500"}>{companionLabel(record)}</span>
          </div>
          <div className={`${DETAIL_ROW} bg-blue-50`}>
            <span>Mulai</span>
            <span>{formatClock(record.startTime)} WIB</span>
          </div>
          <div className={`${DETAIL_ROW} ${endBackground}`}>
            <span>Selesai</span>
            <span>{(isCompleted || isPenalty) && record.endTime ? `${formatClock(record.endTime)} WIB` : "Sedang Berjalan..."}</span>
          </div>
          {isPenalty ? (
            <p className="-mt-2 rounded-b-lg border-x-[3px] border-b-[3px] border-brutal-black bg-brutal-black p-2 pt-3 text-center text-[11px] font-bold text-white">
              Sesi dihentikan karena kamu lupa Scan Out! (0 Menit)
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}