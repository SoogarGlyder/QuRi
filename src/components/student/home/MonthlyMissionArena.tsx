// MonthlyMissionArena.tsx
"use client";

import { CircleCheck, Clock, Flame, Target } from "lucide-react";
import type { ReactNode } from "react";

import ProgressBar from "@/components/ui/ProgressBar";
import { CARD, SECTION, SECTION_TITLE } from "@/components/ui/card-styles";
import type { TargetProgress } from "@/features/gamification/utils/student-stats.util";

interface MissionCardProps {
  readonly title: string;
  readonly icon: ReactNode;
  readonly unit: string;
  readonly goal: TargetProgress;
}

function MissionCard({ title, icon, unit, goal }: MissionCardProps) {
  const isCompleted = goal.percentage >= 100;

  return (
    <li className={`${CARD} flex flex-col gap-3 bg-white p-4`}>
      <div className="flex items-center justify-between">
        <h3 className="m-0 flex items-center gap-2 text-[13px] font-black uppercase text-brutal-black">{icon} {title}</h3>
        {isCompleted ? (
          <>
            <CircleCheck className="shrink-0 text-green-500" size={20} aria-hidden="true" />
            <span className="sr-only">Target tercapai</span>
          </>
        ) : (
          <span className="text-xs font-black uppercase text-slate-500">{goal.progress}/{goal.target} {unit}</span>
        )}
      </div>
      <ProgressBar value={goal.progress} max={goal.target} label={`Kemajuan ${title}`} tone={isCompleted ? "green" : "yellow"} size="lg" />
    </li>
  );
}

interface MonthlyMissionArenaProps {
  readonly counseling: TargetProgress;
  readonly streak: TargetProgress;
}

export default function MonthlyMissionArena({ counseling, streak }: MonthlyMissionArenaProps) {
  return (
    <section className={SECTION} aria-labelledby="monthly-mission-title">
      <h2 id="monthly-mission-title" className={SECTION_TITLE}>
        <Target className="text-brutal-red" aria-hidden="true" /> Target Bulan Ini
      </h2>
      <ul className="m-0 flex list-none flex-col gap-4 p-0 px-4">
        <MissionCard title="Total Jam Konsultasi" unit="jam" goal={counseling} icon={<Clock className="text-brutal-blue" size={16} aria-hidden="true" />} />
        <MissionCard title="Streak Konsul Harian" unit="hari" goal={streak} icon={<Flame className="text-brutal-red" size={16} aria-hidden="true" />} />
      </ul>
    </section>
  );
}