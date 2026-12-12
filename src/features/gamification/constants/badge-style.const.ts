// gamification/constants/badge-style.const.ts
import { GAMIFICATION } from "@/features/gamification/constants/gamification.const";

export type BadgeId = keyof typeof GAMIFICATION.BADGE_DICTIONARY;

/** Kelas Tailwind per lencana (tanpa style inline). TypeScript memaksa setiap id lencana punya kelas. */
export const BADGE_BACKGROUND: Readonly<Record<BadgeId, string>> = {
  first_blood: "bg-red-500",
  burung_hantu: "bg-violet-500",
  konsisten_30: "bg-orange-500",
  weekend_warrior: "bg-blue-600",
  master_mtk: "bg-emerald-600",
  master_fisika: "bg-blue-600",
  master_kimia: "bg-cyan-600",
  master_biologi: "bg-green-600",
  master_inggris: "bg-red-600",
  kutu_buku: "bg-yellow-600",
  penjaga_pintu: "bg-slate-600",
  penunggang_badai: "bg-slate-700",
};

export interface BadgeStyle {
  readonly name: string;
  readonly background: string;
}

export function badgeStyleOf(badgeId: string): BadgeStyle | null {
  if (!(badgeId in GAMIFICATION.BADGE_DICTIONARY)) return null;

  const id = badgeId as BadgeId;

  return { name: GAMIFICATION.BADGE_DICTIONARY[id].name, background: BADGE_BACKGROUND[id] };
}