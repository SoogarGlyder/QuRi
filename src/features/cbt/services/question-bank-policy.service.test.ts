import { describe, expect, it } from "vitest";

import {
  canEditBank,
  canSetOfficial,
  canUseBank,
  canViewBank,
  resolveBankListScope,
  type BankActor,
  type BankHeader,
} from "@/features/cbt/services/question-bank-policy.service";
import { BRANCH_ID } from "@/features/users/constants/branch.const";
import { TEACHER_RANK, USER_ROLE } from "@/features/users/constants/users.const";

const BRANCH = BRANCH_ID.CPT;

function actor(overrides: Partial<BankActor>): BankActor {
  return {
    userId: "someone",
    role: USER_ROLE.TEACHER.id,
    rank: TEACHER_RANK.FULL_TIME,
    branchCode: BRANCH,
    ...overrides,
  };
}

const SUPER_ADMIN = actor({ role: USER_ROLE.ADMIN.id, rank: undefined, branchCode: BRANCH_ID.CENTER });
const ADMIN = actor({ role: USER_ROLE.ADMIN.id, rank: undefined });
const OTHER_BRANCH_ADMIN = actor({ role: USER_ROLE.ADMIN.id, rank: undefined, branchCode: BRANCH_ID.KBY });
const ACADEMIC_STAFF = actor({ rank: TEACHER_RANK.ACADEMIC_STAFF });
const HOMEROOM = actor({ rank: TEACHER_RANK.HOMEROOM });
const OWNER = actor({ userId: "owner" });
const OTHER_TEACHER = actor({ userId: "other" });

const PRIVATE_BANK: BankHeader = { branchCode: BRANCH, creatorId: "owner", isOfficial: false, isActive: true };
const OFFICIAL_BANK: BankHeader = {
  branchCode: BRANCH_ID.CENTER,
  creatorId: "pusat",
  isOfficial: true,
  isActive: true,
};

describe("question bank policy", () => {
  it.each([
    ["super admin", SUPER_ADMIN, true, true, true],
    ["admin of the branch", ADMIN, true, true, true],
    ["admin of another branch", OTHER_BRANCH_ADMIN, false, false, false],
    ["academic staff of the branch", ACADEMIC_STAFF, true, true, true],
    ["homeroom of the branch", HOMEROOM, true, false, true],
    ["the owner", OWNER, true, true, true],
    ["another teacher of the branch", OTHER_TEACHER, false, false, false],
  ])("%s on a private bank → view=%s edit=%s use=%s", (_label, who, view, edit, use) => {
    expect(canViewBank(who, PRIVATE_BANK)).toBe(view);
    expect(canEditBank(who, PRIVATE_BANK)).toBe(edit);
    expect(canUseBank(who, PRIVATE_BANK)).toBe(use);
  });

  it("lets everyone use an official bank, but only a super admin edit it", () => {
    [SUPER_ADMIN, ADMIN, HOMEROOM, OTHER_TEACHER, OTHER_BRANCH_ADMIN].forEach((who) => {
      expect(canUseBank(who, OFFICIAL_BANK)).toBe(true);
    });
    expect(canEditBank(SUPER_ADMIN, OFFICIAL_BANK)).toBe(true);
    expect(canEditBank(ADMIN, OFFICIAL_BANK)).toBe(false);
    expect(canViewBank(OTHER_TEACHER, OFFICIAL_BANK)).toBe(false);
  });

  it("never lets anyone use a deleted bank", () => {
    const deleted = { ...PRIVATE_BANK, isActive: false };

    [SUPER_ADMIN, OWNER].forEach((who) => expect(canUseBank(who, deleted)).toBe(false));
    expect(canUseBank(OTHER_TEACHER, { ...OFFICIAL_BANK, isActive: false })).toBe(false);
  });

  it("limits who can mark a bank official", () => {
    expect(canSetOfficial(SUPER_ADMIN)).toBe(true);
    [ADMIN, ACADEMIC_STAFF, OWNER].forEach((who) => expect(canSetOfficial(who)).toBe(false));
  });

  it("scopes the list by role", () => {
    expect(resolveBankListScope(SUPER_ADMIN)).toEqual({ kind: "all" });
    [ADMIN, ACADEMIC_STAFF, HOMEROOM].forEach((who) => {
      expect(resolveBankListScope(who)).toEqual({ kind: "branch_or_official", branchCode: BRANCH });
    });
    expect(resolveBankListScope(OWNER)).toEqual({ kind: "own_or_official", userId: "owner" });
  });
});