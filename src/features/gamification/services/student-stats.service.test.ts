import { describe, expect, it } from "vitest";

import { canViewStudentStats } from "@/features/gamification/services/student-stats.service";
import { TEACHER_RANK, USER_ROLE } from "@/features/users/constants/users.const";

describe("canViewStudentStats", () => {
  it.each([
    { label: "the student themself", userId: "s1", role: USER_ROLE.STUDENT.id, rank: undefined, expected: true },
    { label: "an admin", userId: "a1", role: USER_ROLE.ADMIN.id, rank: undefined, expected: true },
    { label: "a homeroom teacher", userId: "t1", role: USER_ROLE.TEACHER.id, rank: TEACHER_RANK.HOMEROOM, expected: true },
    { label: "an academic staff teacher", userId: "t2", role: USER_ROLE.TEACHER.id, rank: TEACHER_RANK.ACADEMIC_STAFF, expected: true },
    { label: "a full-time teacher", userId: "t3", role: USER_ROLE.TEACHER.id, rank: TEACHER_RANK.FULL_TIME, expected: false },
    { label: "another student", userId: "s2", role: USER_ROLE.STUDENT.id, rank: undefined, expected: false },
  ])("viewing student s1 as $label → $expected", ({ expected, ...viewer }) => {
    expect(canViewStudentStats(viewer, "s1")).toBe(expected);
  });
});