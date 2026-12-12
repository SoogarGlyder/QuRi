// attendance/utils/consultation-records.util.test.ts
import { describe, expect, it } from "vitest";

import {
  buildConsultationRecords,
  filterConsultationRecords,
  INDEPENDENT_FILTER,
  listFilterOptions,
  summarizeRecords,
} from "@/features/attendance/utils/consultation-records.util";

const HISTORY = [
  { _id: "k1", sessionType: "konsul", status: "selesai", subjectName: "Matematika", startTime: "2026-10-05T07:00:00.000Z", endTime: "2026-10-05T08:00:00.000Z", companionTeacherId: { _id: "t1", name: "Bu Sari" } },
  { _id: "k2", sessionType: "konsul", status: "selesai", subjectName: "Fisika", startTime: "2026-09-20T07:00:00.000Z", endTime: "2026-09-20T07:30:00.000Z", companionTeacherId: null },
  { _id: "c1", sessionType: "kelas", status: "selesai", subjectName: "Kimia", startTime: "2026-10-06T07:00:00.000Z", endTime: "2026-10-06T08:30:00.000Z", extraConsulMinutes: 20 },
  { _id: "c2", sessionType: "kelas", status: "selesai", subjectName: "Kimia", startTime: "2026-10-07T07:00:00.000Z", endTime: "2026-10-07T08:30:00.000Z" },
] as const;

describe("buildConsultationRecords", () => {
  const records = buildConsultationRecords(HISTORY);

  it("adds an extra record for a class with extra minutes, ending where the class ended, newest first", () => {
    expect(records.map(({ id }) => id)).toEqual(["c1:extra", "k1", "k2"]);
    expect(records[0]).toMatchObject({ isExtra: true, subjectName: "Kimia", startTime: "2026-10-06T08:10:00.000Z", endTime: "2026-10-06T08:30:00.000Z", hasCompanion: false });
  });

  it("reads the companion as name, or as a known companion without a name", () => {
    expect(records.find(({ id }) => id === "k1")).toMatchObject({ hasCompanion: true, companionName: "Bu Sari" });
    expect(buildConsultationRecords([{ ...HISTORY[0], companionTeacherId: "t9" }])[0]).toMatchObject({ hasCompanion: true, companionName: null });
  });

  describe("filters and summary", () => {
    it("filters by Jakarta month key, subject, and companion (including independent study)", () => {
      expect(filterConsultationRecords(records, { month: "2026-09", subject: "", teacher: "" }).map(({ id }) => id)).toEqual(["k2"]);
      expect(filterConsultationRecords(records, { month: "", subject: "Kimia", teacher: "" }).map(({ id }) => id)).toEqual(["c1:extra"]);
      expect(filterConsultationRecords(records, { month: "", subject: "", teacher: "Bu Sari" }).map(({ id }) => id)).toEqual(["k1"]);
      expect(filterConsultationRecords(records, { month: "", subject: "", teacher: INDEPENDENT_FILTER }).map(({ id }) => id)).toEqual(["c1:extra", "k2"]);
    });

    it("lists the months newest first, with sorted subjects and teachers", () => {
      expect(listFilterOptions(records)).toEqual({
        months: [{ value: "2026-10", label: "Oktober 2026" }, { value: "2026-09", label: "September 2026" }],
        subjects: ["Fisika", "Kimia", "Matematika"],
        teachers: ["Bu Sari"],
      });
    });

    it("sums only finished records", () => {
      expect(summarizeRecords(records)).toEqual({ hours: 1, minutes: 50, totalSessions: 3 }); // 20 + 60 + 30
      expect(summarizeRecords([])).toEqual({ hours: 0, minutes: 0, totalSessions: 0 });
    });
  });
});