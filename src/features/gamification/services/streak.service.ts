import {
  addDaysToDateKey,
  getWeekdayOfDateKey,
} from "@/shared/utils/date-key.util";

export interface StreakInput {
  /** Kunci tanggal "YYYY-MM-DD" (zona Jakarta) yang punya sesi selesai. */
  readonly studiedDateKeys: ReadonlySet<string>;
  readonly holidayDateKeys: ReadonlySet<string>;
  readonly todayDateKey: string;
  readonly maxDays: number;
  /** Indeks hari bebas (0 = Minggu). */
  readonly freeWeekday: number;
}

type DayVerdict = "counted" | "skipped" | "broken";

function judgeDay(dateKey: string, input: StreakInput): DayVerdict {
  if (input.studiedDateKeys.has(dateKey)) return "counted";

  // Hari ini belum belajar tidak memutus streak.
  if (dateKey === input.todayDateKey) return "skipped";

  const isFreeDay =
    getWeekdayOfDateKey(dateKey) === input.freeWeekday ||
    input.holidayDateKeys.has(dateKey);

  return isFreeDay ? "skipped" : "broken";
}

/** Menghitung hari belajar berturut-turut, mundur dari hari ini, berhenti di hari kosong pertama. */
export function calculateStreak(input: StreakInput): number {
  const verdicts = Array.from({ length: input.maxDays }, (_, dayOffset) =>
    judgeDay(addDaysToDateKey(input.todayDateKey, -dayOffset), input),
  );

  const firstBrokenIndex = verdicts.indexOf("broken");
  const streakVerdicts =
    firstBrokenIndex === -1 ? verdicts : verdicts.slice(0, firstBrokenIndex);

  return streakVerdicts.filter((verdict) => verdict === "counted").length;
}