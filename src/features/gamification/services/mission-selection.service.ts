import type { MissionTemplate } from "@/features/gamification/types/mission.type";

/** Sama dengan `crypto.randomInt(min, max)`: bilangan bulat acak di [min, max). */
export type RandomIntSource = (minInclusive: number, maxExclusive: number) => number;

function pickWithoutReplacement<T>(
  pool: readonly T[],
  count: number,
  randomInt: RandomIntSource,
): readonly T[] {
  if (count <= 0 || pool.length === 0) return [];

  const pickedIndex = randomInt(0, pool.length);
  const picked = pool[pickedIndex];
  if (picked === undefined) return [];

  const remaining = pool.filter((_, index) => index !== pickedIndex);

  return [picked, ...pickWithoutReplacement(remaining, count - 1, randomInt)];
}

/** Memilih `count` misi berbeda secara seragam (tanpa pengembalian). Sumber acak disuntikkan agar bisa diuji. */
export function selectDailyMissions(
  pool: readonly MissionTemplate[],
  count: number,
  randomInt: RandomIntSource,
): readonly MissionTemplate[] {
  return pickWithoutReplacement(pool, count, randomInt);
}