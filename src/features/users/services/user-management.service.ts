import "server-only";

import { formatZodIssues } from "@/core/api/zod-error.util";
import { getDuplicateKeyField, isDuplicateKeyError } from "@/core/errors/error.util";
import { createLogger, serializeError } from "@/core/observability/logger";
import { deleteStudySessionsOfStudent } from "@/features/attendance";
import type { BranchFilter } from "@/features/auth/services/access-policy.service";
import {
  generateTemporaryPassword,
  hashPassword,
} from "@/features/auth/services/password.service";
import { USER_MESSAGE } from "@/features/users/constants/user-message.const";
import { USER_MANAGEMENT_MESSAGE } from "@/features/users/constants/user-management-message.const";
import {
  TEACHER_RANK,
  USER_ROLE,
  USER_STATUS,
  type TeacherRank,
  type UserRole,
  type UserStatus,
} from "@/features/users/constants/users.const";
import {
  createManyUsers,
  createUser,
  deleteAccountInScope,
  findAccountInScope,
  findAdmins,
  findExistingIdentities,
  findTeachers,
  isLastActiveSuperAdmin,
  updateAccountInScope,
  type AccountChanges,
  type AccountScope,
  type ExistingIdentities,
  type NewUserRecord,
} from "@/features/users/repositories/user.repository";
import type {
  AdminCreateInput,
  StudentCreateInput,
  TeacherCreateInput,
} from "@/features/users/schemas/user-management.schema";
import { teacherBulkRowSchema, type TeacherBulkRow } from "@/features/users/schemas/user-management.schema";
import type {
  AdminListItem,
  ManagedAccount,
  TeacherListItem,
} from "@/features/users/schemas/user-record.schema";
import {
  generateParticipantId,
  type ParticipantIdKind,
} from "@/features/users/services/participant-id.service";
import { PARTICIPANT_ID } from "@/features/users/constants/participant-id.const";
import type {
  BulkRegistrationOutcome,
  GeneratedCredential,
  SkippedRow,
} from "@/features/users/services/user-registration.service";

const logger = createLogger("user-management.service");

export interface ManagementActor {
  readonly userId: string;
  readonly role: UserRole;
  readonly branchCode: string;
  readonly isSuperAdmin: boolean;
  readonly branchFilter: BranchFilter;
}

export type ForbiddenReason =
  | "SELF_DEACTIVATION"
  | "SELF_DELETION"
  | "ACADEMIC_STAFF_RANK_RESTRICTED";

export type CreateOutcome =
  | {
      readonly status: "created";
      readonly userId: string;
      readonly username: string;
      /** Terisi hanya bila password dibuat otomatis oleh server. */
      readonly temporaryPassword: string | null;
    }
  | { readonly status: "duplicate"; readonly field: string | null }
  | { readonly status: "forbidden"; readonly reason: ForbiddenReason };

export type UpdateOutcome =
  | {
      readonly status: "updated";
      /** Terisi hanya bila nama benar-benar berubah. */
      readonly newName: string | null;
      readonly hasPasswordChange: boolean;
    }
  | { readonly status: "not_found" }
  | { readonly status: "duplicate"; readonly field: string | null }
  | { readonly status: "forbidden"; readonly reason: ForbiddenReason }
  | { readonly status: "last_super_admin" };

export type DeleteOutcome =
  | { readonly status: "deleted"; readonly hasCleanupFailure: boolean }
  | { readonly status: "not_found" }
  | { readonly status: "forbidden"; readonly reason: ForbiddenReason }
  | { readonly status: "last_super_admin" };

export interface StudentChanges {
  readonly name?: string | undefined;
  readonly phoneNumber?: string | undefined;
  readonly studentClass?: string | null | undefined;
  readonly status?: UserStatus | undefined;
  readonly password?: string | undefined;
}

export interface TeacherChanges {
  readonly name?: string | undefined;
  readonly phoneNumber?: string | undefined;
  readonly teacherCode?: string | undefined;
  readonly status?: UserStatus | undefined;
  readonly rank?: TeacherRank | undefined;
  readonly assignedClasses?: readonly string[] | undefined;
  readonly password?: string | undefined;
}

export interface AdminChanges {
  readonly name?: string | undefined;
  readonly phoneNumber?: string | undefined;
  readonly status?: UserStatus | undefined;
  readonly password?: string | undefined;
}

type AccountBlueprint = Omit<NewUserRecord, "participantId" | "passwordHash" | "status"> & {
  readonly password: string | undefined;
};

type InsertOutcome =
  | { readonly status: "created"; readonly userId: string }
  | { readonly status: "duplicate"; readonly field: string | null };

// ---------------------------------------------------------------------------
// Pembuatan akun
// ---------------------------------------------------------------------------

async function insertWithUniqueParticipantId(
  kind: ParticipantIdKind,
  branchCode: string,
  buildRecord: (participantId: string) => NewUserRecord,
  attempt: number = 1,
): Promise<InsertOutcome> {
  try {
    const { id } = await createUser(buildRecord(generateParticipantId(kind, branchCode)));
    return { status: "created", userId: id };
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;

    const duplicateField = getDuplicateKeyField(error);
    if (duplicateField !== "participantId") return { status: "duplicate", field: duplicateField };
    if (attempt >= PARTICIPANT_ID.MAX_GENERATION_ATTEMPTS) throw error;

    return insertWithUniqueParticipantId(kind, branchCode, buildRecord, attempt + 1);
  }
}

async function createAccount(
  kind: ParticipantIdKind,
  { password, ...blueprint }: AccountBlueprint,
): Promise<CreateOutcome> {
  const isPasswordGenerated = password === undefined;
  const plainPassword = password ?? generateTemporaryPassword();
  const passwordHash = await hashPassword(plainPassword);

  const outcome = await insertWithUniqueParticipantId(
    kind,
    blueprint.branchCode,
    (participantId) => ({
      ...blueprint,
      participantId,
      passwordHash,
      status: USER_STATUS.ACTIVE,
    }),
  );

  if (outcome.status === "duplicate") return outcome;

  return {
    status: "created",
    userId: outcome.userId,
    username: blueprint.username,
    temporaryPassword: isPasswordGenerated ? plainPassword : null,
  };
}

/** Hanya super admin yang boleh memilih cabang; pelaku lain selalu terkunci ke cabangnya. */
function resolveCreationBranch(
  actor: ManagementActor,
  requestedBranchCode: string | undefined,
): string {
  return actor.isSuperAdmin ? (requestedBranchCode ?? actor.branchCode) : actor.branchCode;
}

/** Rank Academic Staff memberi hak ubah data; hanya Admin yang boleh memberi atau mencabutnya. */
function isAcademicStaffRankRestricted(
  actor: ManagementActor,
  currentRank: TeacherRank | undefined,
  requestedRank: TeacherRank | undefined,
): boolean {
  if (actor.role === USER_ROLE.ADMIN.id) return false;
  if (requestedRank === undefined || requestedRank === currentRank) return false;

  return (
    requestedRank === TEACHER_RANK.ACADEMIC_STAFF ||
    currentRank === TEACHER_RANK.ACADEMIC_STAFF
  );
}

export function createStudentAccount(
  actor: ManagementActor,
  input: StudentCreateInput,
): Promise<CreateOutcome> {
  return createAccount("STUDENT", {
    role: USER_ROLE.STUDENT.id,
    name: input.name,
    username: input.username,
    phoneNumber: input.phoneNumber,
    branchCode: resolveCreationBranch(actor, input.branchCode),
    password: input.password,
    studentClass: input.studentClass,
    teacherCode: null,
  });
}

export async function createTeacherAccount(
  actor: ManagementActor,
  input: TeacherCreateInput,
): Promise<CreateOutcome> {
  if (isAcademicStaffRankRestricted(actor, undefined, input.rank)) {
    return { status: "forbidden", reason: "ACADEMIC_STAFF_RANK_RESTRICTED" };
  }

  const isHomeroom = input.rank === TEACHER_RANK.HOMEROOM;

  return createAccount("TEACHER", {
    role: USER_ROLE.TEACHER.id,
    name: input.name,
    username: input.username,
    phoneNumber: input.phoneNumber,
    branchCode: resolveCreationBranch(actor, input.branchCode),
    password: input.password,
    studentClass: null,
    teacherCode: input.teacherCode,
    ...(input.rank !== undefined && {
      rank: input.rank,
      isTutor: isHomeroom,
      assignedClasses: isHomeroom ? (input.assignedClasses ?? []) : [],
    }),
  });
}

export function createAdminAccount(input: AdminCreateInput): Promise<CreateOutcome> {
  return createAccount("ADMIN", {
    role: USER_ROLE.ADMIN.id,
    name: input.name,
    username: input.username,
    phoneNumber: input.phoneNumber,
    branchCode: input.branchCode,
    password: input.password,
    studentClass: null,
    teacherCode: null,
  });
}

// ---------------------------------------------------------------------------
// Pembaruan akun
// ---------------------------------------------------------------------------

export interface UpdateRequest {
  readonly actor: ManagementActor;
  readonly role: UserRole;
  readonly targetId: string;
  readonly changes: Omit<AccountChanges, "passwordHash">;
  readonly password: string | undefined;
  readonly findForbiddenReason?: (target: ManagedAccount) => ForbiddenReason | null;
}

export async function updateAccount({
  actor,
  role,
  targetId,
  changes,
  password,
  findForbiddenReason,
}: UpdateRequest): Promise<UpdateOutcome> {
  const scope: AccountScope = { role, branchFilter: actor.branchFilter };

  const target = await findAccountInScope(scope, targetId);
  if (target === null) return { status: "not_found" };

  const isSelfDeactivation =
    target.id === actor.userId && changes.status === USER_STATUS.INACTIVE;
  const forbiddenReason: ForbiddenReason | null = isSelfDeactivation
    ? "SELF_DEACTIVATION"
    : (findForbiddenReason?.(target) ?? null);
  if (forbiddenReason !== null) return { status: "forbidden", reason: forbiddenReason };

  // Hash baru dihitung setelah semua pengecekan lolos (menghemat CPU bcryptjs).
  const passwordHash = password === undefined ? undefined : await hashPassword(password);

  try {
    const wasUpdated = await updateAccountInScope(scope, targetId, {
      ...changes,
      passwordHash,
    });
    if (!wasUpdated) return { status: "not_found" };
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return { status: "duplicate", field: getDuplicateKeyField(error) };
    }
    throw error;
  }

  return {
    status: "updated",
    newName:
      changes.name !== undefined && changes.name !== target.name ? changes.name : null,
    hasPasswordChange: passwordHash !== undefined,
  };
}

export function updateStudentAccount(
  actor: ManagementActor,
  studentId: string,
  { password, ...changes }: StudentChanges,
): Promise<UpdateOutcome> {
  return updateAccount({
    actor,
    role: USER_ROLE.STUDENT.id,
    targetId: studentId,
    changes,
    password,
  });
}

export function updateTeacherAccount(
  actor: ManagementActor,
  teacherId: string,
  { password, rank, assignedClasses, ...profileChanges }: TeacherChanges,
): Promise<UpdateOutcome> {
  const isHomeroom = rank === TEACHER_RANK.HOMEROOM;
  const rankChanges =
    rank === undefined
      ? {}
      : { rank, isTutor: isHomeroom, assignedClasses: isHomeroom ? (assignedClasses ?? []) : [] };

  return updateAccount({
    actor,
    role: USER_ROLE.TEACHER.id,
    targetId: teacherId,
    changes: { ...profileChanges, ...rankChanges },
    password,
    findForbiddenReason: (target) =>
      isAcademicStaffRankRestricted(actor, target.rank, rank)
        ? "ACADEMIC_STAFF_RANK_RESTRICTED"
        : null,
  });
}

export async function updateAdminAccount(
  actor: ManagementActor,
  adminId: string,
  { password, ...changes }: AdminChanges,
): Promise<UpdateOutcome> {
  if (changes.status !== undefined && changes.status !== USER_STATUS.ACTIVE && (await isLastActiveSuperAdmin(adminId))) {
    return { status: "last_super_admin" };
  }

  return updateAccount({
    actor,
    role: USER_ROLE.ADMIN.id,
    targetId: adminId,
    changes,
    password,
  });
}

// ---------------------------------------------------------------------------
// Penghapusan akun
// ---------------------------------------------------------------------------

/**
- Penghapus admin selalu super admin dan tidak boleh menghapus dirinya sendiri,
- jadi minimal dua super admin ada saat penghapusan terjadi.
 */
async function deleteAccount(
  actor: ManagementActor,
  role: UserRole,
  targetId: string,
): Promise<DeleteOutcome> {
  if (targetId === actor.userId) return { status: "forbidden", reason: "SELF_DELETION" };

  const wasDeleted = await deleteAccountInScope(
    { role, branchFilter: actor.branchFilter },
    targetId,
  );

  return wasDeleted ? { status: "deleted", hasCleanupFailure: false } : { status: "not_found" };
}

export async function deleteStudentAccount(
  actor: ManagementActor,
  studentId: string,
): Promise<DeleteOutcome> {
  const outcome = await deleteAccount(actor, USER_ROLE.STUDENT.id, studentId);
  if (outcome.status !== "deleted") return outcome;

  try {
    await deleteStudySessionsOfStudent(studentId);
    return outcome;
  } catch (error) {
    logger.error("Failed to delete the study sessions of a deleted student.", {
      studentId,
      error: serializeError(error),
    });
    return { status: "deleted", hasCleanupFailure: true };
  }
}

/** Data pengajar yang merujuk akun ini (jadwal, absensi, kuis) tidak ikut dihapus. Pertimbangkan status nonaktif. */
export function deleteTeacherAccount(
  actor: ManagementActor,
  teacherId: string,
): Promise<DeleteOutcome> {
  return deleteAccount(actor, USER_ROLE.TEACHER.id, teacherId);
}

export async function deleteAdminAccount(actor: ManagementActor, adminId: string): Promise<DeleteOutcome> {
  if (await isLastActiveSuperAdmin(adminId)) return { status: "last_super_admin" };

  return deleteAccount(actor, USER_ROLE.ADMIN.id, adminId);
}

// ---------------------------------------------------------------------------
// Daftar akun
// ---------------------------------------------------------------------------

export function listTeacherAccounts(
  actor: ManagementActor,
): Promise<readonly TeacherListItem[]> {
  return findTeachers(actor.branchFilter);
}

export function listAdminAccounts(): Promise<readonly AdminListItem[]> {
  return findAdmins();
}

// ---------------------------------------------------------------------------
// Bulk pengajar
// ---------------------------------------------------------------------------

type TeacherRowDecision =
  | {
      readonly kind: "accepted";
      readonly rowNumber: number;
      readonly data: TeacherBulkRow;
      readonly branchCode: string;
    }
  | { readonly kind: "skipped"; readonly rowNumber: number; readonly reason: string };

type AcceptedTeacherRow = Extract<TeacherRowDecision, { kind: "accepted" }>;

function isAcceptedTeacherRow(decision: TeacherRowDecision): decision is AcceptedTeacherRow {
  return decision.kind === "accepted";
}

const NO_EXISTING_IDENTITIES: ExistingIdentities = {
  usernames: new Set<string>(),
  participantIds: new Set<string>(),
  teacherCodes: new Set<string>(),
};

function hasExistingIdentity(
  { data }: AcceptedTeacherRow,
  existing: ExistingIdentities,
): boolean {
  return (
    existing.usernames.has(data.username) ||
    existing.teacherCodes.has(data.teacherCode) ||
    (data.participantId !== undefined && existing.participantIds.has(data.participantId))
  );
}

export async function createTeacherAccountsInBulk(
  actor: ManagementActor,
  rawRows: readonly unknown[],
): Promise<BulkRegistrationOutcome> {
  const parsedRows = rawRows.map((rawRow, index) => ({
    rowNumber: index + 1,
    result: teacherBulkRowSchema.safeParse(rawRow),
  }));

  const invalidRows: readonly SkippedRow[] = parsedRows.flatMap(({ rowNumber, result }) =>
    result.success ? [] : [{ rowNumber, reason: formatZodIssues(result.error) }],
  );
  const validRows = parsedRows.flatMap(({ rowNumber, result }) =>
    result.success ? [{ rowNumber, data: result.data }] : [],
  );

  const localDecisions = validRows.map(({ rowNumber, data }, index): TeacherRowDecision => {
    const hasEarlierDuplicate =
      validRows.findIndex(
        (other) =>
          other.data.username === data.username ||
          other.data.teacherCode === data.teacherCode,
      ) < index;

    return hasEarlierDuplicate
      ? { kind: "skipped", rowNumber, reason: USER_MESSAGE.DUPLICATE_IN_FILE }
      : {
          kind: "accepted",
          rowNumber,
          data,
          branchCode: resolveCreationBranch(actor, data.branchCode),
        };
  });

  const candidateRows = localDecisions.filter(isAcceptedTeacherRow);
  const existingIdentities =
    candidateRows.length === 0
      ? NO_EXISTING_IDENTITIES
      : await findExistingIdentities({
          usernames: candidateRows.map(({ data }) => data.username),
          participantIds: candidateRows.flatMap(({ data }) =>
            data.participantId === undefined ? [] : [data.participantId],
          ),
          teacherCodes: candidateRows.map(({ data }) => data.teacherCode),
        });

  const finalDecisions = localDecisions.map((decision): TeacherRowDecision =>
    isAcceptedTeacherRow(decision) && hasExistingIdentity(decision, existingIdentities)
      ? {
          kind: "skipped",
          rowNumber: decision.rowNumber,
          reason: USER_MANAGEMENT_MESSAGE.TEACHER_ALREADY_REGISTERED,
        }
      : decision,
  );

  // bcryptjs berjalan di JavaScript murni: Promise.all tidak mempercepat. Atur maxDuration halaman.
  const preparedRows = await Promise.all(
    finalDecisions.filter(isAcceptedTeacherRow).map(async ({ rowNumber, data, branchCode }) => {
      const isPasswordGenerated = data.password === undefined;
      const plainPassword = data.password ?? generateTemporaryPassword();

      const record: NewUserRecord = {
        name: data.name,
        username: data.username,
        participantId: data.participantId ?? generateParticipantId("TEACHER", branchCode),
        phoneNumber: data.phoneNumber,
        passwordHash: await hashPassword(plainPassword),
        role: USER_ROLE.TEACHER.id,
        status: USER_STATUS.ACTIVE,
        branchCode,
        studentClass: null,
        teacherCode: data.teacherCode,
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
    generatedCredentials: preparedRows.flatMap(({ credential }) =>
      credential ? [credential] : [],
    ),
    hasConflict: insertOutcome.hasConflict,
  };
}