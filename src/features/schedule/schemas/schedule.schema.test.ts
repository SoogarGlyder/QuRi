import { beforeEach, describe, expect, it, vi } from "vitest";

import { journalContentSchema, adminJournalEntriesSchema, teacherJournalContentSchema, teacherJournalEntriesSchema } from "@/features/schedule/schemas/journal.schema";
import {
  scheduleCreateSchema,
  scheduleUpdateSchema,
} from "@/features/schedule/schemas/schedule.schema";

const mocks = vi.hoisted(() => ({ getMediaEnvConfig: vi.fn() }));

vi.mock("@/core/config/env", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/core/config/env")>()),
  getMediaEnvConfig: mocks.getMediaEnvConfig,
}));

const VALID_CREATE = {
  teacher: " bu-sari ",
  date: "2026-10-05",
  subjectName: "Matematika",
  targetClass: "10-1",
  startTime: "14:30",
  endTime: "16:00",
  meetingNumber: "3",
};

describe("scheduleCreateSchema", () => {
  it("normalizes text and accepts a numeric string for the meeting number", () => {
    expect(scheduleCreateSchema.parse(VALID_CREATE)).toMatchObject({
      teacher: "bu-sari",
      meetingNumber: 3,
    });
  });

  it("normalizes full ISO dates to the Jakarta calendar date", () => {
    expect(scheduleCreateSchema.parse({ ...VALID_CREATE, date: "2026-10-05T20:00:00.000Z" }).date).toBe("2026-10-06");
    expect(scheduleCreateSchema.parse({ ...VALID_CREATE, date: "2026-10-05T00:00:00.000Z" }).date).toBe("2026-10-05");
  });

  it.each([
    ["a date that does not exist", { date: "2026-02-31" }],
    ["a subject outside the options", { subjectName: "Menggambar" }],
    ["a class outside the options", { targetClass: "13-1" }],
    ["a time without a leading zero", { startTime: "8:00" }],
    ["an end time before the start time", { startTime: "16:00", endTime: "14:30" }],
    ["an end time equal to the start time", { startTime: "14:30", endTime: "14:30" }],
    ["a zero meeting number", { meetingNumber: 0 }],
    ["a huge meeting number", { meetingNumber: 5000 }],
    ["an empty teacher", { teacher: "   " }],
  ])("rejects %s", (_label, override) => {
    expect(scheduleCreateSchema.safeParse({ ...VALID_CREATE, ...override }).success).toBe(false);
  });
});

describe("scheduleUpdateSchema", () => {
  it("treats blank form values as unchanged", () => {
    expect(scheduleUpdateSchema.parse({ date: "", subjectName: "", targetClass: "10-2", teacher: "" })).toEqual({
      date: undefined,
      subjectName: undefined,
      targetClass: "10-2",
      teacher: undefined,
      startTime: undefined,
      endTime: undefined,
    });
  });

  it("rejects an update that changes nothing", () => {
    expect(scheduleUpdateSchema.safeParse({ date: "", teacher: "" }).success).toBe(false);
  });

  it("requires start and end time together, in the right order", () => {
    expect(scheduleUpdateSchema.safeParse({ startTime: "14:30" }).success).toBe(false);
    expect(scheduleUpdateSchema.safeParse({ startTime: "16:00", endTime: "14:30" }).success).toBe(false);
    expect(scheduleUpdateSchema.safeParse({ startTime: "14:30", endTime: "16:00" }).success).toBe(true);
  });
});

describe("journal content", () => {
  const CLOUD_URL = "https://res.cloudinary.com/mycloud/image/upload/a.png";

  beforeEach(() => {
    mocks.getMediaEnvConfig.mockReturnValue({ cloudName: "mycloud" });
  });

  it("trims, deduplicates, and drops blank photo links, also from the old comma separated form", () => {
    const content = journalContentSchema.parse({
      chapter: " Bab 1 ",
      boardGallery: `${CLOUD_URL}, ,${CLOUD_URL}`,
      groupPhoto: "",
    });

    expect(content).toEqual({ chapter: "Bab 1", subChapter: "", boardGallery: [CLOUD_URL], groupPhoto: null });
  });

  it.each([
    ["a plain http link", "http://res.cloudinary.com/mycloud/image/upload/a.png"],
    ["another host", "https://evil.example.com/mycloud/a.png"],
    ["another cloudinary account", "https://res.cloudinary.com/othercloud/image/upload/a.png"],
  ])("rejects %s as a photo", (_label, url) => {
    expect(journalContentSchema.safeParse({ chapter: "x", boardGallery: [url], groupPhoto: null }).success).toBe(false);
  });

  it("limits the number of board photos", () => {
    const photos = Array.from({ length: 21 }, (_, index) => `https://res.cloudinary.com/mycloud/image/upload/${index}.png`);

    expect(journalContentSchema.safeParse({ chapter: "x", boardGallery: photos, groupPhoto: null }).success).toBe(false);
  });

  it("requires a chapter only on the teacher path", () => {
    const input = { chapter: "  ", boardGallery: [], groupPhoto: null };

    expect(journalContentSchema.safeParse(input).success).toBe(true);
    expect(teacherJournalContentSchema.safeParse(input).success).toBe(false);
  });
});

describe("journal entries", () => {
  const STUDENT_ID = "507f1f77bcf86cd799439011";

  it("turns the admin payload into entries keyed by session, with blanks meaning clear", () => {
    const [entry] = adminJournalEntriesSchema.parse([{ sessionId: "abc", extraConsulMinutes: "", testScore: "" }]);

    expect(entry).toEqual({
      studentId: null,
      sessionId: "abc",
      status: null,
      notes: undefined,
      testScore: null,
      extraConsulMinutes: 0,
    });
  });

  it("turns the teacher payload into entries keyed by student and ignores the label for 'not attended'", () => {
    const entries = teacherJournalEntriesSchema.parse([
      { studentId: STUDENT_ID, name: "x", attendanceStatus: " Sakit ", notes: " demam ", testScore: "80" },
      { studentId: STUDENT_ID, name: "x", attendanceStatus: "belum absen", notes: "", testScore: "" },
    ]);

    expect(entries[0]).toMatchObject({ status: "sakit", notes: "demam", testScore: 80, studentId: STUDENT_ID });
    expect(entries[1]).toMatchObject({ status: null, notes: null, testScore: null });
  });

  it.each([
    ["a score above 100", { testScore: 101 }],
    ["a negative score", { testScore: -1 }],
    ["a score that is not a number", { testScore: "abc" }],
    ["a status that cannot be set by hand", { attendanceStatus: "berjalan" }],
    ["an invalid student id", { studentId: "123" }],
  ])("rejects %s", (_label, override) => {
    const entry = { studentId: STUDENT_ID, attendanceStatus: "selesai", notes: "", testScore: 80, ...override };

    expect(teacherJournalEntriesSchema.safeParse([entry]).success).toBe(false);
  });

  it("rejects more extra minutes than the cap and more entries than the cap", () => {
    expect(adminJournalEntriesSchema.safeParse([{ sessionId: "a", extraConsulMinutes: 301, testScore: "" }]).success).toBe(false);
    expect(adminJournalEntriesSchema.safeParse(Array.from({ length: 301 }, () => ({ sessionId: "a", extraConsulMinutes: 0, testScore: "" }))).success).toBe(false);
  });

  it("defaults to no entries", () => {
    expect(adminJournalEntriesSchema.parse(undefined)).toEqual([]);
    expect(teacherJournalEntriesSchema.parse(undefined)).toEqual([]);
  });
});