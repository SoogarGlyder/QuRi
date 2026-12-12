"use client";

import { Star, Trophy } from "lucide-react";
import Image from "next/image";

import ProgressBar from "@/components/ui/ProgressBar";
import { badgeStyleOf } from "@/features/gamification/constants/badge-style.const";
import { calculateLevel } from "@/features/gamification/utils/student-level.util";
import type { UserLoginDTO } from "@/features/dashboard";
import type { MonthlyStats } from "@/features/gamification/utils/student-stats.util";
import { formatFullDate } from "@/shared/utils/display-date.util";

interface StudentHeaderProps {
  readonly student: Pick<UserLoginDTO, "name" | "totalExp" | "badges" | "username" | "participantId">;
  readonly stats: MonthlyStats;
  readonly streakDays: number;
  /** Hari menuju UTBK; null bila bukan kandidat atau tanggalnya sudah lewat. */
  readonly utbkDaysLeft: number | null;
  readonly onOpenLeaderboard: () => void;
}

const STAT_CARD = "flex flex-col justify-center rounded-xl border-[3px] border-brutal-black bg-slate-50 p-3 shadow-brutal";
const STAT_LABEL = "mb-1 text-[11px] font-black uppercase text-slate-600";

export default function StudentHeader({ student, stats, streakDays, utbkDaysLeft, onOpenLeaderboard }: StudentHeaderProps) {
  const level = calculateLevel(student.totalExp);
  const badges = student.badges.flatMap((badge) => {
    const style = badgeStyleOf(badge.badgeId);

    return style === null ? [] : [{ badge, style }];
  });

  return (
    <header className="relative z-10 overflow-hidden bg-brutal-blue px-6 pb-12 pt-[env(safe-area-inset-top)] text-white shadow-[0_4px_0_var(--color-brutal-black)]">
      <div aria-hidden="true" className="absolute -right-5 -top-5 z-0 size-[120px] rounded-full border-4 border-brutal-black bg-brutal-red" />
      <div aria-hidden="true" className="absolute -bottom-10 -left-10 z-0 size-[100px] rotate-45 rounded-2xl border-4 border-brutal-black bg-brutal-yellow" />

      <div className="relative z-10 mb-6 pt-6">
        <div className="inline-block rounded-xl border-[3px] border-brutal-black bg-white px-5 py-2 shadow-brutal">
          <Image src="/logo-qr-panjang.png" alt="Quantum Research" width={140} height={40} className="h-auto w-[140px]" priority />
        </div>
      </div>

      <div className="relative z-10 mb-6 w-full">
        <p className="ml-0.5 text-sm font-extrabold uppercase tracking-wide text-slate-100">Selamat datang!</p>
        <h1 className="m-0 text-[32px] font-black leading-tight tracking-tight text-white [text-shadow:3px_3px_0_var(--color-brutal-black)]">{student.name}</h1>

        <div className="mt-4 rounded-xl border border-white/20 bg-white/15 p-3 backdrop-blur-md">
          <div className="mb-2 flex justify-between text-[13px] font-bold text-white">
            <span className="flex items-center gap-1.5"><Star className="text-brutal-yellow" size={14} aria-hidden="true" /> Level {level.level}</span>
            <span>{level.expIntoLevel} / {level.expPerLevel} EXP</span>
          </div>
          <ProgressBar value={level.expIntoLevel} max={level.expPerLevel} label={`Progres menuju Level ${level.level + 1}`} size="sm" />
        </div>

        {badges.length > 0 ? (
          <ul className="m-0 mt-3 flex list-none flex-wrap gap-2 p-0">
            {badges.map(({ badge, style }) => (
              <li
                key={badge.badgeId}
                title={`Didapat: ${formatFullDate(badge.earnedAt)}`}
                className={`rounded-xl px-2.5 py-1 text-[11px] font-bold text-white shadow-[0_2px_4px_rgba(0,0,0,0.2)] ${style.background}`}
              >
                {style.name}
              </li>
            ))}
          </ul>
        ) : null}

        <p className="mt-4 inline-flex items-center rounded-lg border-[3px] border-brutal-black bg-brutal-yellow px-3 py-1.5 text-[13px] font-bold text-brutal-black shadow-brutal-sm">
          {student.username} | {student.participantId}
        </p>
      </div>

      <section aria-labelledby="monthly-stats-title" className="relative z-20 mt-2 rounded-2xl border-[3px] border-brutal-black bg-white p-5 text-brutal-black shadow-brutal-lg">
        <h2 id="monthly-stats-title" className="mb-4 border-b-[3px] border-brutal-black pb-2 text-[13px] font-black uppercase tracking-widest text-brutal-blue">
          Pencapaian Bulan Ini
        </h2>
        <p className="mb-4 rounded-xl border-[3px] border-brutal-black bg-brutal-yellow px-3 py-2 text-center font-black uppercase tracking-wide shadow-brutal">{stats.rankTitle}</p>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className={STAT_CARD}>
            <span className={STAT_LABEL}>Lama Belajar</span>
            <span className="text-base font-black text-brutal-blue">{stats.counselingHours}j {stats.remainingMinutes}m</span>
          </div>
          <div className={STAT_CARD}>
            <span className={STAT_LABEL}>Kehadiran</span>
            <span className="text-base font-black text-green-700">
              {stats.attendancePercentage}% <span className="text-[11px] text-slate-500">({stats.attendedClassesCount}/{stats.mandatorySchedulesThisMonth})</span>
            </span>
          </div>
          <div className={STAT_CARD}>
            <span className={STAT_LABEL}>Mapel Terambis</span>
            <span className="truncate text-sm font-black">{stats.mostAmbitiousSubject}</span>
          </div>
          <div className={STAT_CARD}>
            <span className={STAT_LABEL}>{utbkDaysLeft !== null ? "TKA UTBK" : "🔥 Streak Konsul"}</span>
            <span className="text-base font-black text-brutal-red">{utbkDaysLeft !== null ? `H-${utbkDaysLeft}` : `${streakDays} Hari`}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenLeaderboard}
          className="brutal-btn mt-5 flex w-full items-center justify-center gap-2 border-[3px] bg-brutal-black p-3.5 text-sm text-brutal-yellow shadow-brutal hover:-translate-y-0.5 active:translate-y-1"
        >
          <Trophy size={18} aria-hidden="true" /> Lihat Top 10 Ambis
        </button>
      </section>
    </header>
  );
}