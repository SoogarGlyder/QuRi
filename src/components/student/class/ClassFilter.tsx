// class/ClassFilter.tsx
"use client";

import { Search } from "lucide-react";
import { useId } from "react";

interface ClassFilterProps {
  readonly searchQuery: string;
  readonly onSearchChange: (query: string) => void;
}

export default function ClassFilter({ searchQuery, onSearchChange }: ClassFilterProps) {
  const inputId = useId();

  return (
    <div className="relative mx-4 -mb-1 mt-6">
      <label htmlFor={inputId} className="sr-only">Cari riwayat</label>
      <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} aria-hidden="true" />
      <input
        id={inputId}
        type="search"
        autoComplete="off"
        placeholder="Cari mapel, bab, atau pengajar. Pisahkan dengan koma."
        value={searchQuery}
        onChange={(event) => onSearchChange(event.target.value)}
        className="w-full rounded-xl border-[3px] border-brutal-black bg-white py-3 pl-12 pr-4 text-[14px] font-black text-brutal-black shadow-brutal-sm outline-none transition-colors duration-100 placeholder:font-extrabold placeholder:text-slate-400 focus:translate-x-px focus:translate-y-px focus:bg-blue-50 focus:shadow-none sm:text-[15px]"
      />
    </div>
  );
}