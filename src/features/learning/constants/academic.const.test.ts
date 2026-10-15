import { describe, expect, it } from "vitest";

import { ACADEMIC_PERIOD, IMPORTANT_EVENTS } from "@/features/learning/constants/academic.const";
import { timeUtil } from "@/shared/utils/time.util";

describe("academic calendar constants", () => {
  it("keeps every holiday inside the academic period", () => {
    IMPORTANT_EVENTS.HOLIDAYS.forEach((holiday) => {
      expect(holiday >= ACADEMIC_PERIOD.START && holiday <= ACADEMIC_PERIOD.END).toBe(true);
    });
  });

  it("lists holidays in ascending order without duplicates", () => {
    const sortedUniqueHolidays = [...new Set(IMPORTANT_EVENTS.HOLIDAYS)].sort();

    expect([...IMPORTANT_EVENTS.HOLIDAYS]).toEqual(sortedUniqueHolidays);
  });

  // Sengaja gagal setelah tahun ajaran berakhir: pengingat memperbarui kalender,
  // karena hari libur yang hilang memutus streak siswa tanpa pesan apa pun.
  it("reminds you to update the calendar once the academic period has ended", () => {
    expect(timeUtil.getJakartaDateString() <= ACADEMIC_PERIOD.END).toBe(true);
  });
});