import "server-only";

import { isDuplicateKeyError } from "@/core/errors/error.util";
import {
  generateTemporaryPassword,
  hashPassword,
} from "@/features/auth/services/password.service";
import {
  USER_ROLE,
  USER_STATUS,
  type UserRole,
} from "@/features/users/constants/users.const";
import { USER_MESSAGE } from "@/features/users/constants/user-message.const";
import {
  createManyUsers,
  createUser,
  findExistingIdentities,
  type NewUserRecord,
} from "@/features/users/repositories/user.repository";
import {
  studentRegistrationSchema,
  type StudentRegistrationInput,
  type TeacherRegistrationInput,
} from "@/features/users/schemas/user-registration.schema";
import { formatZodIssues } from "@/core/api/zod-error.util";
import {
  resolveRegistrationBranch,
  type BranchRejectionReason,
} from "@/features/users/services/branch-resolver.service";

export interface RegistrationActor {
  readonly branchCode: string;
  readonly isSuperAdmin: boolean;
}

export type CreateAccountResult =
  | {
      readonly status: "created";
      readonly userId: string;
      readonly username: string;
      /** Hanya terisi bila password dibuat otomatis oleh server. */
      readonly temporaryPassword: string | null;
    }
  | { readonly status: "duplicate" }
  | { readonly status: "branch_rejected"; readonly reason: BranchRejectionReason };

export interface SkippedRow {
  readonly rowNumber: number;
  readonly reason: string;
}

export interface GeneratedCredential {
  readonly rowNumber: number;
  readonly name: string;
  readonly username: string;
  readonly temporaryPassword: string;
}

export interface BulkRegistrationOutcome {
  readonly requestedCount: number;
  readonly createdCount: number;
  readonly skippedRows: readonly SkippedRow[];
  readonly generatedCredentials: readonly GeneratedCredential[];
  readonly hasConflict: boolean;
}

interface AccountDraft {
  readonly name: string;
  readonly username: string;
  readonly participantId: string;
  readonly phoneNumber: string;
  readonly password: string | undefined;
  readonly studentClass: string | null;
  readonly teacherCode: string | null;
}

async function createAccount(
  actor: RegistrationActor,
  role: UserRole,
  draft: AccountDraft,
): Promise<CreateAccountResult> {
  const branch = resolveRegistrationBranch({
    participantId: draft.participantId,
    actorBranchCode: actor.branchCode,
    isActorSuperAdmin: actor.isSuperAdmin,
  });
  if (!branch.ok) return { status: "branch_rejected", reason: branch.reason };

  const isPasswordGenerated = draft.password === undefined;
  const plainPassword = draft.password ?? generateTemporaryPassword();

  try {
    const { id } = await createUser({
      name: draft.name,
      username: draft.username,
      participantId: draft.participantId,
      phoneNumber: draft.phoneNumber,
      passwordHash: await hashPassword(plainPassword),
      role,
      status: USER_STATUS.ACTIVE,
      branchCode: branch.branchCode,
      studentClass: draft.studentClass,
      teacherCode: draft.teacherCode,
    });

    return {
      status: "created",
      userId: id,
      username: draft.username,
      temporaryPassword: isPasswordGenerated ? plainPassword : null,
    };
  } catch (error) {
    // Sumber kebenaran duplikat adalah unique index, bukan pre-check (bebas race condition).
    if (isDuplicateKeyError(error)) return { status: "duplicate" };
    throw error;
  }
}

export function createStudentAccount(
  actor: RegistrationActor,
  input: StudentRegistrationInput,
): Promise<CreateAccountResult> {
  return createAccount(actor, USER_ROLE.STUDENT.id, { ...input, teacherCode: null });
}

export function createTeacherAccount(
  actor: RegistrationActor,
  input: TeacherRegistrationInput,
): Promise<CreateAccountResult> {
  return createAccount(actor, USER_ROLE.TEACHER.id, { ...input, studentClass: null });
}

type RowDecision =
  | {
      readonly kind: "accepted";
      readonly rowNumber: number;
      readonly data: StudentRegistrationInput;
      readonly branchCode: string;
    }
  | { readonly kind: "skipped"; readonly rowNumber: number; readonly reason: string };

type AcceptedRow = Extract<RowDecision, { kind: "accepted" }>;

function isAcceptedRow(decision: RowDecision): decision is AcceptedRow {
  return decision.kind === "accepted";
}

export async function createStudentAccountsInBulk(
  actor: RegistrationActor,
  rawRows: readonly unknown[],
): Promise<BulkRegistrationOutcome> {
  const parsedRows = rawRows.map((rawRow, index) => ({
    rowNumber: index + 1,
    result: studentRegistrationSchema.safeParse(rawRow),
  }));

  const invalidRows: readonly SkippedRow[] = parsedRows.flatMap(({ rowNumber, result }) =>
    result.success ? [] : [{ rowNumber, reason: formatZodIssues(result.error) }],
  );

  const validRows = parsedRows.flatMap(({ rowNumber, result }) =>
    result.success ? [{ rowNumber, data: result.data }] : [],
  );

  const localDecisions = validRows.map(({ rowNumber, data }, index): RowDecision => {
    const hasEarlierDuplicate =
      validRows.findIndex(
        (other) =>
          other.data.username === data.username ||
          other.data.participantId === data.participantId,
      ) < index;
    if (hasEarlierDuplicate) {
      return { kind: "skipped", rowNumber, reason: USER_MESSAGE.DUPLICATE_IN_FILE };
    }

    const branch = resolveRegistrationBranch({
      participantId: data.participantId,
      actorBranchCode: actor.branchCode,
      isActorSuperAdmin: actor.isSuperAdmin,
    });
    return branch.ok
      ? { kind: "accepted", rowNumber, data, branchCode: branch.branchCode }
      : { kind: "skipped", rowNumber, reason: USER_MESSAGE[branch.reason] };
  });

  const candidateRows = localDecisions.filter(isAcceptedRow);
  const existingIdentities =
    candidateRows.length === 0
      ? { usernames: new Set<string>(), participantIds: new Set<string>() }
      : await findExistingIdentities({
          usernames: candidateRows.map(({ data }) => data.username),
          participantIds: candidateRows.map(({ data }) => data.participantId),
        });

  const finalDecisions = localDecisions.map((decision): RowDecision =>
    isAcceptedRow(decision) &&
    (existingIdentities.usernames.has(decision.data.username) ||
      existingIdentities.participantIds.has(decision.data.participantId))
      ? { kind: "skipped", rowNumber: decision.rowNumber, reason: USER_MESSAGE.ALREADY_REGISTERED }
      : decision,
  );

  const acceptedRows = finalDecisions.filter(isAcceptedRow);

  // bcryptjs berjalan di JavaScript murni: Promise.all tidak mempercepat, hanya merangkum kode.
  const preparedRows = await Promise.all(
    acceptedRows.map(async ({ rowNumber, data, branchCode }) => {
      const isPasswordGenerated = data.password === undefined;
      const plainPassword = data.password ?? generateTemporaryPassword();

      const record: NewUserRecord = {
        name: data.name,
        username: data.username,
        participantId: data.participantId,
        phoneNumber: data.phoneNumber,
        passwordHash: await hashPassword(plainPassword),
        role: USER_ROLE.STUDENT.id,
        status: USER_STATUS.ACTIVE,
        branchCode,
        studentClass: data.studentClass,
        teacherCode: null,
      };
      const credential: GeneratedCredential | null = isPasswordGenerated
        ? { rowNumber, name: data.name, username: data.username, temporaryPassword: plainPassword }
        : null;

      return { record, credential };
    }),
  );

  const insertOutcome =
    preparedRows.length === 0
      ? { insertedCount: 0, hasConflict: false }
      : await createManyUsers(preparedRows.map(({ record }) => record));

  const skippedByDecision: readonly SkippedRow[] = finalDecisions.flatMap((decision) =>
    decision.kind === "skipped"
      ? [{ rowNumber: decision.rowNumber, reason: decision.reason }]
      : [],
  );

  return {
    requestedCount: rawRows.length,
    createdCount: insertOutcome.insertedCount,
    skippedRows: [...invalidRows, ...skippedByDecision].sort(
      (first, second) => first.rowNumber - second.rowNumber,
    ),
    generatedCredentials: preparedRows.flatMap(({ credential }) => (credential ? [credential] : [])),
    hasConflict: insertOutcome.hasConflict,
  };
}