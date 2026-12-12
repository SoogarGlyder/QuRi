// class/ClassHistoryList.tsx
"use client";

import { UserRound } from "lucide-react";

import AttendanceBadge, { type AttendanceSessionLike } from "@/components/student/class/AttendanceBadge";
import PaginationBar from "@/components/ui/PaginationBar";
import { CARD_PRESSABLE, EMPTY_NOTE, PILL } from "@/components/ui/card-styles";
import type { ScheduleEntry } from "@/features/dashboard";
import { formatFullDate } from "@/shared/utils/display-date.util";

export interface ClassHistoryRow {
  readonly item: ScheduleEntry;
  readonly relatedSession: AttendanceSessionLike | null;
}

interface ClassHistoryListProps {
  readonly rows: readonly ClassHistoryRow[];
  readonly totalPages: number;
  readonly currentPage: number;
  readonly onPageChange: (page: number) => void;
  readonly onOpenNotes: (item: ScheduleEntry) => void;
}

export default function ClassHistoryList({ rows, totalPages, currentPage, onPageChange, onOpenNotes }: ClassHistoryListProps) {
  return (
    <div className="border-b-4 border-brutal-black py-6">
      <p className="mb-4 px-4 text-sm font-black uppercase tracking-widest text-slate-500">Pilih kelas untuk melihat foto papan</p>

      {rows.length === 0 ? (
        <p className={EMPTY_NOTE}>Belum ada riwayat kelas pada periode ini.</p>
      ) : (
        <>
          <ul className="m-0 flex list-none flex-col gap-4 p-0 px-4">
            {rows.map(({ item, relatedSession }) => (
              <li key={item._id} className={`${CARD_PRESSABLE} bg-brutal-light`}>
                <button type="button" onClick={() => onOpenNotes(item)} aria-label={`Foto papan ${item.subjectName}, ${formatFullDate(item.date)}`} className="flex w-full flex-col gap-3 p-4 text-left">
                  <span className="flex w-full items-center justify-between">
                    <span className={`${PILL} bg-brutal-yellow text-brutal-black`}>{formatFullDate(item.date)}</span>
                    <span className={`${PILL} bg-white text-center text-brutal-red`}>{item.startTime} - {item.endTime}</span>
                  </span>
                  <span className="m-0 text-2xl font-black uppercase tracking-tight text-brutal-black">{item.subjectName}</span>
                  <span className="mt-1 flex w-full items-center justify-between">
                    {item.teacherName || item.teacherCode ? (
                      <span className="flex items-center gap-1.5 rounded-lg border-2 border-dashed border-slate-300 bg-slate-100 px-2 py-1 text-xs font-bold text-slate-600">
                        <UserRound className="shrink-0 text-brutal-blue" size={13} aria-hidden="true" />
                        Pengajar: <span className="font-black text-brutal-black">{item.teacherName ?? item.teacherCode}</span>
                      </span>
                    ) : (
                      <span />
                    )}
                    {item.meetingNumber ? (
                      <span className="min-w-fit rounded-md border-2 border-brutal-black bg-brutal-blue px-3 py-1 text-sm font-black uppercase text-white">P-{item.meetingNumber}</span>
                    ) : null}
                  </span>
                  <span className="mt-1 flex w-full flex-wrap gap-2 border-t-[3px] border-slate-300 pt-3">
                    <AttendanceBadge relatedSession={relatedSession} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {totalPages > 1 ? (
            <div className="mt-6 flex w-full justify-center">
              <PaginationBar totalPages={totalPages} currentPage={currentPage} onPageChange={onPageChange} />
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}