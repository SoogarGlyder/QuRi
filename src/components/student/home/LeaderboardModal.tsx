// LeaderboardModal.tsx
"use client";

import { Crown, Medal, PackageOpen, Trophy, X } from "lucide-react";
import { useId } from "react";

import Dialog from "@/components/ui/Dialog";
import { formatMinutes } from "@/shared/utils/display-date.util";

export interface LeaderboardViewItem {
  readonly id: string;
  readonly rank: number;
  readonly name: string;
  readonly studentClass: string;
  readonly minutes: number;
  /** Baris milik siswa yang sedang melihat. */
  readonly isCurrentUser: boolean;
}

interface LeaderboardModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly entries: readonly LeaderboardViewItem[];
  readonly isLoading: boolean;
  readonly error: string | null;
}

const ROW_BASE = "flex items-center justify-between rounded-2xl border-[3px] border-brutal-black p-4 shadow-brutal transition-all";

function rowTone(item: LeaderboardViewItem): string {
  if (item.rank === 1) return "scale-[1.02] border-4 bg-brutal-yellow shadow-brutal-lg";
  if (item.rank === 2) return "bg-slate-100 shadow-brutal-lg";
  if (item.rank === 3) return "bg-orange-100 shadow-brutal-lg";

  return item.isCurrentUser ? "bg-blue-100" : "bg-white";
}

function RankMark({ rank }: { readonly rank: number }) {
  if (rank === 1) return <Crown className="text-white drop-shadow-[2px_2px_0_var(--color-brutal-black)]" size={28} aria-label="Peringkat 1" />;
  if (rank === 2) return <Medal className="text-slate-500" size={24} aria-label="Peringkat 2" />;
  if (rank === 3) return <Medal className="text-amber-700" size={24} aria-label="Peringkat 3" />;

  return <span className="w-10 text-center text-xl font-black text-brutal-black">{rank}</span>;
}

export default function LeaderboardModal({ isOpen, onClose, entries, isLoading, error }: LeaderboardModalProps) {
  const titleId = useId();

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      labelledBy={titleId}
      backdropClassName="app-column fixed inset-0 flex flex-col justify-end bg-black/80 backdrop-blur-sm"
      panelClassName="relative h-[85dvh] animate-slide-up overflow-y-auto rounded-t-[24px] border-x-4 border-t-4 border-brutal-black bg-brutal-light p-6 outline-none"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Tutup klasemen"
        className="absolute right-5 top-5 flex size-9 items-center justify-center rounded-full border-[3px] border-brutal-black bg-brutal-red text-white shadow-brutal-sm active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
      >
        <X size={16} aria-hidden="true" />
      </button>

      <h2 id={titleId} className="mb-6 flex items-center gap-2 text-2xl font-black uppercase tracking-tight text-brutal-black">
        <Trophy className="text-brutal-yellow" aria-hidden="true" /> Top 10 Ambis
      </h2>

      {isLoading ? (
        <div role="status" aria-label="Memuat klasemen" className="flex flex-col gap-4">
          {[1, 2, 3].map((slot) => (
            <div key={slot} className="h-20 rounded-2xl border-[3px] border-brutal-black bg-slate-200 motion-safe:animate-pulse" />
          ))}
        </div>
      ) : error !== null ? (
        <p role="alert" className="rounded-xl border-[3px] border-brutal-black bg-red-100 p-4 text-center text-sm font-black uppercase text-brutal-red">{error}</p>
      ) : entries.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-10 text-center">
          <PackageOpen className="mb-2 text-slate-400" size={48} aria-hidden="true" />
          <p className="py-4 text-sm font-extrabold uppercase text-slate-500">Belum ada data klasemen untuk kategori ini.</p>
        </div>
      ) : (
        <ol className="m-0 flex list-none flex-col gap-4 p-0 pb-6">
          {entries.map((item) => (
            <li key={item.id} aria-current={item.isCurrentUser ? "true" : undefined} className={`${ROW_BASE} ${rowTone(item)}`}>
              <div className="flex items-center gap-4">
                <div className="flex w-10 shrink-0 justify-center"><RankMark rank={item.rank} /></div>
                <div className="flex flex-col">
                  <p className="m-0 text-sm font-black uppercase tracking-tight text-brutal-black">
                    {item.name}{item.isCurrentUser ? " (Kamu)" : ""}
                  </p>
                  <span className="mt-1 w-fit rounded border border-brutal-black bg-white/70 px-2 py-0.5 text-[10px] font-black uppercase text-slate-600">{item.studentClass}</span>
                </div>
              </div>
              <span className="shrink-0 rounded-xl border-[3px] border-brutal-black bg-white px-3 py-1.5 text-sm font-black uppercase text-brutal-black shadow-brutal-sm">
                {formatMinutes(item.minutes)}
              </span>
            </li>
          ))}
        </ol>
      )}
    </Dialog>
  );
}