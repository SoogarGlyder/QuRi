// DailyMissionArena.tsx
"use client";

import { CircleCheck, Gift, ListChecks } from "lucide-react";

import ProgressBar from "@/components/ui/ProgressBar";
import { CARD, EMPTY_NOTE, SECTION, SECTION_TITLE } from "@/components/ui/card-styles";
import type { MissionEntry } from "@/features/dashboard";

interface DailyMissionArenaProps {
  readonly missions: readonly MissionEntry[];
  /** Kode misi yang sedang diklaim (tombol dikunci agar tidak terkirim dua kali). */
  readonly claimingCode: string | null;
  readonly onClaim: (missionCode: string) => void;
  readonly message: { readonly text: string; readonly isError: boolean } | null;
}

function cardTone(mission: MissionEntry): string {
  if (mission.isClaimed) return "bg-green-100 text-slate-700 opacity-80 shadow-none";

  return mission.isCompleted ? "bg-yellow-50 text-brutal-black" : "bg-white text-brutal-black";
}

export default function DailyMissionArena({ missions, claimingCode, onClaim, message }: DailyMissionArenaProps) {
  return (
    <section className={SECTION} aria-labelledby="daily-mission-title">
      <h2 id="daily-mission-title" className={SECTION_TITLE}>
        <ListChecks className="text-purple-600" aria-hidden="true" /> Misi Hari Ini
      </h2>

      <div role="status" aria-live="polite">
        {message !== null ? (
          <p className={`mx-4 mb-4 rounded-xl border-[3px] border-brutal-black p-3 text-center text-xs font-black uppercase shadow-brutal-sm ${message.isError ? "bg-red-200 text-brutal-red" : "bg-brutal-yellow text-brutal-black"}`}>
            {message.text}
          </p>
        ) : null}
      </div>

      {missions.length === 0 ? (
        <p className={EMPTY_NOTE}>Belum ada misi untuk hari ini. Semangat!</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-4 p-0 px-4">
          {missions.map((mission) => (
            <li key={mission._id} className={`${CARD} flex flex-col gap-3 p-4 transition-all duration-150 ${cardTone(mission)}`}>
              <div className="flex items-start justify-between gap-4">
                <h3 className={`m-0 text-[13px] font-black uppercase leading-snug ${mission.isClaimed ? "text-slate-400 line-through" : ""}`}>{mission.title}</h3>
                <span className="flex shrink-0 items-center gap-1 rounded-md border-2 border-brutal-blue bg-blue-50 px-2 py-1 text-xs font-black text-brutal-blue">
                  <Gift size={14} aria-hidden="true" /> +{mission.expBonus} EXP
                </span>
              </div>

              <div className="mt-1 flex items-center justify-between">
                <span className="text-xs font-black text-slate-600">Progress: {mission.progress} / {mission.target}</span>
                {mission.isClaimed ? (
                  <span className="flex items-center gap-1 text-xs font-black uppercase text-green-600">
                    <CircleCheck size={14} aria-hidden="true" /> Diklaim
                  </span>
                ) : mission.isCompleted ? (
                  <button
                    type="button"
                    disabled={claimingCode !== null}
                    onClick={() => onClaim(mission._id)}
                    className="brutal-btn rounded-lg border-2 bg-brutal-yellow px-3 py-1.5 text-xs text-brutal-black shadow-brutal-sm hover:-translate-y-0.5 active:translate-y-0.5"
                  >
                    {claimingCode === mission._id ? "Mengklaim..." : "Klaim Hadiah"}
                  </button>
                ) : (
                  <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Sedang Berjalan</span>
                )}
              </div>

              {mission.isClaimed ? null : (
                <ProgressBar value={mission.progress} max={mission.target} label={`Progres misi ${mission.title}`} tone={mission.isCompleted ? "green" : "slate"} />
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}