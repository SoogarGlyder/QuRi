// consul/ConsulFilter.tsx
"use client";

import { useId } from "react";

import {
  INDEPENDENT_FILTER,
  type ConsultationFilters,
  type FilterOptions,
  type RecordsSummary,
} from "@/features/attendance/utils/consultation-records.util";

interface ConsulFilterProps {
  readonly filters: ConsultationFilters;
  readonly options: FilterOptions;
  readonly summary: RecordsSummary;
  readonly onChange: (key: keyof ConsultationFilters, value: string) => void;
}

const SELECT_CLASS =
  "w-full min-w-[100px] flex-1 cursor-pointer rounded-xl border-[3px] border-brutal-black bg-slate-200 px-3 py-2.5 text-sm font-black text-brutal-black shadow-brutal-sm outline-none transition-all hover:bg-slate-300 focus:bg-blue-50";

export default function ConsulFilter({ filters, options, summary, onChange }: ConsulFilterProps) {
  const uid = useId();

  return (
    <div className="relative z-10 mx-4 my-6 rounded-2xl border-[3px] border-brutal-black bg-white p-4 shadow-brutal-lg">
      <div className="mb-3 flex flex-wrap gap-3">
        <label htmlFor={`${uid}-month`} className="sr-only">Filter bulan</label>
        <select id={`${uid}-month`} value={filters.month} onChange={(event) => onChange("month", event.target.value)} className={SELECT_CLASS}>
          <option value="">Semua Bulan</option>
          {options.months.map((month) => <option key={month.value} value={month.value}>{month.label}</option>)}
        </select>

        <label htmlFor={`${uid}-subject`} className="sr-only">Filter mata pelajaran</label>
        <select id={`${uid}-subject`} value={filters.subject} onChange={(event) => onChange("subject", event.target.value)} className={SELECT_CLASS}>
          <option value="">Semua Mapel</option>
          {options.subjects.map((subject) => <option key={subject} value={subject}>{subject}</option>)}
        </select>
      </div>

      <label htmlFor={`${uid}-teacher`} className="sr-only">Filter pengajar pendamping</label>
      <select id={`${uid}-teacher`} value={filters.teacher} onChange={(event) => onChange("teacher", event.target.value)} className={SELECT_CLASS}>
        <option value="">Semua Pengajar</option>
        <option value={INDEPENDENT_FILTER}>Belajar Mandiri</option>
        {options.teachers.map((teacher) => <option key={teacher} value={teacher}>{teacher}</option>)}
      </select>

      <div role="status" className="mt-4 flex items-center justify-between rounded-xl border-[3px] border-brutal-black bg-blue-50 p-4 shadow-brutal-sm">
        <div>
          <p className="m-0 text-xs font-black uppercase tracking-wide text-blue-900">Total Waktu Konsul</p>
          <p className="m-0 mt-1 text-xl font-black tracking-tight text-brutal-black">
            {summary.hours > 0 ? `${summary.hours} Jam ` : ""}{summary.minutes} Menit
          </p>
        </div>
        <span className="whitespace-nowrap rounded-lg border-2 border-brutal-black bg-blue-900 px-3 py-1.5 text-sm font-black text-brutal-yellow shadow-brutal-sm">{summary.totalSessions} Sesi</span>
      </div>
    </div>
  );
}