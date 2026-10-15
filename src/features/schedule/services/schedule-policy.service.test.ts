import { describe, expect, it } from "vitest";

import {
  canManageSchedule,
  canReadJournal,
  canWriteJournal,
  resolveClassScope,
  type ScheduleActor,
} from "@/features/schedule/services/schedule-policy.service";
import { BRANCH_ID } from "@/features/users/constants/branch.const";
import { TEACHER_RANK, USER_ROLE } from "@/features/users/constants/users.const";

const SCHEDULE = { branchCode: BRANCH_ID.CPT, teacherId: "teacher-owner", targetClass: "10-2" };

function actor(overrides: Partial<ScheduleActor>): ScheduleActor {
  return {
    userId: "someone",
    role: USER_ROLE.TEACHER.id,
    rank: TEACHER_RANK.FULL_TIME,
    branchCode: BRANCH_ID.CPT,
    assignedClasses: [],
    ...overrides,
  };
}

const SUPER_ADMIN = actor({ role: USER_ROLE.ADMIN.id, rank: undefined, branchCode: BRANCH_ID.CENTER });
const ADMIN = actor({ role: USER_ROLE.ADMIN.id, rank: undefined });
const OTHER_BRANCH_ADMIN = actor({ role: USER_ROLE.ADMIN.id, rank: undefined, branchCode: BRANCH_ID.KBY });
const ACADEMIC_STAFF = actor({ rank: TEACHER_RANK.ACADEMIC_STAFF });
const HOMEROOM = actor({ rank: TEACHER_RANK.HOMEROOM, assignedClasses: ["10-1"] });
const OWNER = actor({ userId: "teacher-owner" });
const OTHER_TEACHER = actor({});

describe("schedule policy matrix", () => {
  it.each([
    ["super admin", SUPER_ADMIN, true, true, true],
    ["admin of the branch", ADMIN, true, true, true],
    ["admin of another branch", OTHER_BRANCH_ADMIN, false, false, false],
    ["academic staff", ACADEMIC_STAFF, true, true, true],
    ["homeroom outside its classes", HOMEROOM, false, false, false],
    ["the owner teacher", OWNER, false, true, true],
    ["another teacher", OTHER_TEACHER, false, false, false],
  ])("%s → manage=%s read=%s write=%s", (_label, who, manage, read, write) => {
    expect(canManageSchedule(who, SCHEDULE)).toBe(manage);
    expect(canReadJournal(who, SCHEDULE)).toBe(read);
    expect(canWriteJournal(who, SCHEDULE)).toBe(write);
  });

  it("lets a homeroom teacher read, but never write, a class it supervises", () => {
    const supervised = { ...SCHEDULE, targetClass: "10-1" };

    expect(canReadJournal(HOMEROOM, supervised)).toBe(true);
    expect(canWriteJournal(HOMEROOM, supervised)).toBe(false);
    expect(canManageSchedule(HOMEROOM, supervised)).toBe(false);
  });

  it("denies everything when the schedule belongs to another branch, even for its owner", () => {
    const foreign = { ...SCHEDULE, branchCode: BRANCH_ID.KBY };

    expect(canReadJournal(OWNER, foreign)).toBe(false);
    expect(canWriteJournal(OWNER, foreign)).toBe(false);
  });
});

describe("resolveClassScope", () => {
  it("restricts only homeroom teachers that have supervised classes", () => {
    expect(resolveClassScope(HOMEROOM)).toEqual(["10-1"]);
    expect(resolveClassScope(actor({ rank: TEACHER_RANK.HOMEROOM, assignedClasses: [] }))).toBeNull();
    expect(resolveClassScope(ACADEMIC_STAFF)).toBeNull();
    expect(resolveClassScope(ADMIN)).toBeNull();
  });
});