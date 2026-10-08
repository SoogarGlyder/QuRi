import { describe, expect, it } from "vitest";

import { QUANTUM_BRANCHES } from "@/features/users/constants/branch.const";
import { resolveRegistrationBranch } from "@/features/users/services/branch-resolver.service";

const CPT = QUANTUM_BRANCHES.CPT.id;
const KBY = QUANTUM_BRANCHES.KBY.id;

describe("resolveRegistrationBranch", () => {
  it("lets a super admin choose the branch from the participant id prefix", () => {
    expect(
      resolveRegistrationBranch({ participantId: `${KBY}001`, actorBranchCode: QUANTUM_BRANCHES.CENTER.id, isActorSuperAdmin: true }),
    ).toEqual({ ok: true, branchCode: KBY });
  });

  it("rejects an unknown prefix for a super admin", () => {
    expect(
      resolveRegistrationBranch({ participantId: "999999001", actorBranchCode: QUANTUM_BRANCHES.CENTER.id, isActorSuperAdmin: true }),
    ).toEqual({ ok: false, reason: "UNKNOWN_BRANCH_PREFIX" });
  });

  it("keeps other actors inside their own branch", () => {
    expect(resolveRegistrationBranch({ participantId: `${KBY}001`, actorBranchCode: CPT, isActorSuperAdmin: false })).toEqual({ ok: false, reason: "BRANCH_MISMATCH" });
    expect(resolveRegistrationBranch({ participantId: `${CPT}001`, actorBranchCode: CPT, isActorSuperAdmin: false })).toEqual({ ok: true, branchCode: CPT });
  });
});