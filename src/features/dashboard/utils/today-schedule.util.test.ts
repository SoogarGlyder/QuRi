// dashboard/utils/today-schedule.util.test.ts
import { describe, expect, it } from "vitest";

import { selectSchedulesOfDay } from "@/features/dashboard/utils/today-schedule.util";

describe("selectSchedulesOfDay", () => {
  const items = [
    { id: "a", date: "2026-10-05T00:00:00.000Z" },
    { id: "b", date: "2026-10-05T17:30:00.000Z" }, // 6 Okt 00:30 WIB
    { id: "c", date: "2026-10-06T00:00:00.000Z" },
  ];

  it("selects by Jakarta day, not by UTC day", () => {
    expect(selectSchedulesOfDay(items, "2026-10-05").map(({ id }) => id)).toEqual(["a"]);
    expect(selectSchedulesOfDay(items, "2026-10-06").map(({ id }) => id)).toEqual(["b", "c"]);
    expect(selectSchedulesOfDay([], "2026-10-05")).toEqual([]);
  });
});