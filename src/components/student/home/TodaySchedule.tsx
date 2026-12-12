// TodaySchedule.tsx
"use client";

import { CalendarDays, UserRound } from "lucide-react";

import { CARD_PRESSABLE, EMPTY_NOTE, PILL, SECTION, SECTION_TITLE } from "@/components/ui/card-styles";
import type { ScheduleEntry } from "@/features/dashboard";
import { formatFullDate } from "@/shared/utils/display-date.util";

interface TodayScheduleProps {
  /** Jadwal kelas hari ini yang belum berakhir. */
  readonly schedule: readonly ScheduleEntry[];
  readonly onGoToScan: () => void;
}

export default function TodaySchedule({ schedule, onGoToScan }: TodayScheduleProps) {
  return (
    <section className={SECTION} aria-labelledby="today-schedule-title">
      <h2 id="today-schedule-title" className={SECTION_TITLE}>
        <CalendarDays className="text-brutal-blue" aria-hidden="true" /> Jadwal Hari Ini
      </h2>

      {schedule.length === 0 ? (
        <p className={EMPTY_NOTE}>Tidak ada kelas hari ini</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-4 p-0 px-4">
          {schedule.map((entry) => (
            <li key={entry._id}>
              <button
                type="button"
                onClick={onGoToScan}
                aria-label={`${entry.subjectName}, ${entry.startTime} sampai ${entry.endTime}. Buka pemindai untuk absen.`}
                className={`${CARD_PRESSABLE} flex w-full flex-col gap-3 bg-[#ffebcd] p-4 text-left`}
              >
                <span className="flex w-full items-center justify-between">
                  <span className={`${PILL} bg-brutal-yellow text-brutal-black`}>{formatFullDate(entry.date)}</span>
                  <span className={`${PILL} bg-white text-center text-brutal-red`}>{entry.startTime} - {entry.endTime}</span>
                </span>
                <span className="m-0 text-2xl font-black uppercase tracking-tight text-brutal-black">{entry.subjectName}</span>
                <span className="mt-1 flex w-full items-center justify-between">
                  {entry.teacherName || entry.teacherCode ? (
                    <span className="flex items-center gap-1.5 rounded-lg border-2 border-dashed border-slate-300 bg-slate-100 px-2 py-1 text-xs font-bold text-slate-600">
                      <UserRound className="shrink-0 text-brutal-blue" size={13} aria-hidden="true" />
                      Pengajar: <span className="font-black text-brutal-black">{entry.teacherName ?? entry.teacherCode}</span>
                    </span>
                  ) : (
                    <span />
                  )}
                  <span className="min-w-fit rounded-md border-2 border-brutal-black bg-brutal-blue px-3 py-1 text-sm font-black uppercase text-white">
                    P-{entry.meetingNumber ?? "?"}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}