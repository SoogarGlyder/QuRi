import { CBT_LIMIT } from "@/features/cbt/constants/cbt-limit.const";

/** Sama dengan `crypto.randomInt(min, max)`: bilangan bulat acak di [min, max). */
export type RandomIntSource = (minInclusive: number, maxExclusive: number) => number;

const MS_PER_SECOND = 1_000;
const MS_PER_MINUTE = 60_000;

export type SubmissionTiming = "on_time" | "expired";

export function calculateExpiresAt(startedAt: Date, durationMinutes: number): Date {
  return new Date(startedAt.getTime() + durationMinutes * MS_PER_MINUTE);
}

export function isAttemptExpired(expiresAt: Date, now: Date): boolean {
  return now.getTime() >= expiresAt.getTime();
}

export function calculateRemainingSeconds(expiresAt: Date, now: Date): number {
  return Math.max(0, Math.floor((expiresAt.getTime() - now.getTime()) / MS_PER_SECOND));
}

/** Pengumpulan diterima sampai batas akhir + toleransi latensi jaringan; setelah itu ditolak (TIMEOUT). */
export function decideSubmissionTiming(
  expiresAt: Date,
  now: Date,
  graceSeconds: number = CBT_LIMIT.SUBMIT_GRACE_SECONDS,
): SubmissionTiming {
  return now.getTime() <= expiresAt.getTime() + graceSeconds * MS_PER_SECOND ? "on_time" : "expired";
}

function shuffle<T>(items: readonly T[], randomInt: RandomIntSource): readonly T[] {
  if (items.length <= 1) return items;

  const pickedIndex = randomInt(0, items.length);
  const picked = items[pickedIndex];
  if (picked === undefined) return items;

  return [
    picked,
    ...shuffle(items.filter((_, index) => index !== pickedIndex), randomInt),
  ];
}

/** Urutan soal untuk satu percobaan: asli, atau diacak seragam bila kuis mengacak. Sumber acak disuntikkan. */
export function orderQuestionIds(
  questionIds: readonly string[],
  shouldRandomize: boolean,
  randomInt: RandomIntSource,
): readonly string[] {
  return shouldRandomize ? shuffle(questionIds, randomInt) : questionIds;
}