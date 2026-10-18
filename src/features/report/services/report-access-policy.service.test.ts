import { describe, expect, it, vi } from "vitest";

import {
  canViewStudentReport,
  canViewTeacherPayroll,
  type ReportActor,
} from "@/features/report/services/report-access-policy.service";
import { BRANCH_ID } from "@/features/users/constants/branch.const";
import { TEACHER_RANK, USER_ROLE } from "@/features/users/constants/users.const";

vi.mock("@/features/schedule", async () => ({
  canViewClass: (await import("@/features/schedule/services/schedule-policy.service")).canViewClass,
}));

const BRANCH = BRANCH_ID.CPT;

function actor(overrides: Partial<ReportActor>): ReportActor {
  return { userId: "u", role: USER_ROLE.TEACHER.id, rank: TEACHER_RANK.FULL_TIME, branchCode: BRANCH, assignedClasses: [], ...overrides };
}

const SUPER_ADMIN = actor({ role: USER_ROLE.ADMIN.id, rank: undefined, branchCode: BRANCH_ID.CENTER });
const ADMIN = actor({ role: USER_ROLE.ADMIN.id, rank: undefined });
const OTHER_BRANCH_ADMIN = actor({ role: USER_ROLE.ADMIN.id, rank: undefined, branchCode: BRANCH_ID.KBY });
const ACADEMIC_STAFF = actor({ rank: TEACHER_RANK.ACADEMIC_STAFF });
const HOMEROOM = actor({ rank: TEACHER_RANK.HOMEROOM, assignedClasses: ["10-1"] });
const HOMEROOM_WITHOUT_CLASSES = actor({ rank: TEACHER_RANK.HOMEROOM });
const TEACHER = actor({});
const STUDENT = actor({ role: USER_ROLE.STUDENT.id, rank: undefined });

const STUDENT_OF_10_1 = { branchCode: BRANCH, studentClass: "10-1" };

describe("report access policy", () => {
  it.each([
    ["super admin", SUPER_ADMIN, true, true],
    ["admin of the branch", ADMIN, true, true],
    ["admin of another branch", OTHER_BRANCH_ADMIN, false, false],
    ["academic staff", ACADEMIC_STAFF, true, false],
    ["homeroom with the class", HOMEROOM, true, false],
    ["homeroom without classes", HOMEROOM_WITHOUT_CLASSES, true, false],
    ["a teacher", TEACHER, false, false],
    ["a student", STUDENT, false, false],
  ])("%s → student report=%s, payroll=%s", (_label, who, studentReport, payroll) => {
    expect(canViewStudentReport(who, STUDENT_OF_10_1)).toBe(studentReport);
    expect(canViewTeacherPayroll(who, { branchCode: BRANCH })).toBe(payroll);
  });

  it("keeps a homeroom teacher out of the reports of other classes", () => {
    expect(canViewStudentReport(HOMEROOM, { branchCode: BRANCH, studentClass: "10-2" })).toBe(false);
    expect(canViewStudentReport(HOMEROOM, { branchCode: BRANCH, studentClass: null })).toBe(false);
  });
});