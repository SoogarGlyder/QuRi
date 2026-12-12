import "server-only";
import mongoose, { type ClientSession } from "mongoose";
import { isValidObjectId, escapeRegex } from "@/shared/utils/validation.util";
import { cache } from "react";
import type { ZodError } from "zod";

import { connectToDatabase } from "@/core/infrastructure/database/mongodb";
import { isDuplicateKeyError } from "@/core/errors/error.util";
import { createLogger } from "@/core/observability/logger";
import type { BranchFilter } from "@/features/auth/services/access-policy.service";
import { BRANCH_ID } from "@/features/users/constants/branch.const";
import {
  USER_ROLE,
  USER_STATUS,
  TEACHER_RANK,
  type TeacherRank,
  type UserRole,
  type UserStatus,
} from "@/features/users/constants/users.const";
import User from "@/features/users/models/user.model";
import {
  ADMIN_LIST_FIELDS,
  TEACHER_LIST_FIELDS,
  adminListItemSchema,
  authSnapshotSchema,
  loginCandidateSchema,
  managedAccountSchema,
  teacherListItemSchema,
  studentProfileSchema,
  type StudentProfile,
  type AdminListItem,
  type AuthSnapshot,
  type LoginCandidate,
  type ManagedAccount,
  type TeacherListItem,
} from "@/features/users/schemas/user-record.schema";

const logger = createLogger("user.repository");

const MAX_LOGIN_CANDIDATES = 5;

export interface NewUserRecord {
  readonly name: string;
  readonly username: string;
  readonly participantId: string;
  readonly phoneNumber: string;
  readonly passwordHash: string;
  readonly role: UserRole;
  readonly status: UserStatus;
  readonly branchCode: string;
  readonly studentClass: string | null;
  readonly teacherCode: string | null;
  readonly rank?: TeacherRank | undefined;
  readonly isTutor?: boolean | undefined;
  readonly assignedClasses?: readonly string[] | undefined;
}

export interface ExistingIdentities {
  readonly usernames: ReadonlySet<string>;
  readonly participantIds: ReadonlySet<string>;
  readonly teacherCodes: ReadonlySet<string>;
}

export interface ClassStudent {
  readonly id: string;
  readonly name: string;
  readonly participantId: string;
}

export interface TeacherCandidate {
  readonly id: string;
  readonly name: string;
  readonly teacherCode: string | null;
  readonly branchCode: string;
}

export type TeacherLookup =
  | { readonly status: "found"; readonly teacher: TeacherCandidate }
  | { readonly status: "not_found" | "ambiguous" };

const AMBIGUITY_PROBE_LIMIT = 2;

function toCandidate(document: {
  readonly _id: mongoose.Types.ObjectId;
  readonly name: string;
  readonly teacherCode?: string | null;
  readonly branchCode: string;
}): TeacherCandidate {
  return {
    id: document._id.toString(),
    name: document.name,
    teacherCode: document.teacherCode ?? null,
    branchCode: document.branchCode,
  };
}

function toLookup(candidates: readonly TeacherCandidate[]): TeacherLookup | null {
  if (candidates.length === 0) return null;
  const [first] = candidates;
  return candidates.length === 1 && first !== undefined
    ? { status: "found", teacher: first }
    : { status: "ambiguous" };
}

/** Semua operasi berdasarkan id wajib membawa scope: role entitas + filter cabang pelaku. */
export interface AccountScope {
  readonly role: UserRole;
  readonly branchFilter: BranchFilter;
}

/** Field yang boleh diubah. `username`, `participantId`, `branchCode`, dan `role` sengaja tidak ada. */
export interface AccountChanges {
  readonly name?: string | undefined;
  readonly phoneNumber?: string | undefined;
  readonly status?: UserStatus | undefined;
  readonly studentClass?: string | null | undefined;
  readonly teacherCode?: string | undefined;
  readonly rank?: TeacherRank | undefined;
  readonly isTutor?: boolean | undefined;
  readonly assignedClasses?: readonly string[] | undefined;
  readonly passwordHash?: string | undefined;
}

export interface BulkInsertOutcome {
  readonly insertedCount: number;
  readonly hasConflict: boolean;
}

function listInvalidFields(error: ZodError): string[] {
  return error.issues.map((issue) => issue.path.map(String).join("."));
}

function buildScopedFilter(scope: AccountScope, accountId: string) {
  return { _id: accountId, role: scope.role, ...scope.branchFilter };
}

function buildUpdateSet({
  passwordHash,
  ...profileChanges
}: AccountChanges): Record<string, unknown> {
  const definedChanges = Object.fromEntries(
    Object.entries(profileChanges).filter(([, value]) => value !== undefined),
  );

  return passwordHash === undefined
    ? definedChanges
    : { ...definedChanges, password: passwordHash, passwordChangedAt: new Date() };
}

function toUserDocument(record: NewUserRecord) {
  return {
    name: record.name,
    username: record.username,
    participantId: record.participantId,
    phoneNumber: record.phoneNumber,
    password: record.passwordHash,
    role: record.role,
    status: record.status,
    branchCode: record.branchCode,
    ...(record.studentClass !== null && { studentClass: record.studentClass }),
    ...(record.teacherCode !== null && { teacherCode: record.teacherCode }),
    ...(record.rank !== undefined && { rank: record.rank }),
    ...(record.isTutor !== undefined && { isTutor: record.isTutor }),
    ...(record.assignedClasses !== undefined && {
      assignedClasses: [...record.assignedClasses],
    }),
  };
}

function readInsertedCount(error: unknown): number {
  return typeof error === "object" &&
    error !== null &&
    "insertedCount" in error &&
    typeof error.insertedCount === "number"
    ? error.insertedCount
    : 0;
}

/** Dedup per request di render tree; di luar itu hasilnya tetap benar, hanya tanpa dedup. */
export const findAuthSnapshotById = cache(
  async (userId: string): Promise<AuthSnapshot | null> => {
    if (!isValidObjectId(userId)) return null;

    await connectToDatabase();

    const userDocument = await User.findById(userId)
      .select("role rank status branchCode assignedClasses passwordChangedAt")
      .lean();

    if (!userDocument) return null;

    const parsedSnapshot = authSnapshotSchema.safeParse(userDocument);

    if (!parsedSnapshot.success) {
      logger.error("User document does not match the auth snapshot schema.", {
        userId,
        invalidFields: parsedSnapshot.error.issues.map((issue) => issue.path.map(String).join(".")),
      });
      return null;
    }

    return parsedSnapshot.data;
  },
);

/** Hanya admin yang bisa login dengan username; siswa dan pengajar punya pengenal tambahan. */
export async function findLoginCandidates(
  identifier: string,
): Promise<readonly LoginCandidate[]> {
  await connectToDatabase();

  const usernameValue = identifier.toLowerCase();
  const codeValue = identifier.toUpperCase();

  const userDocuments = await User.find({
    $or: [
      { role: USER_ROLE.ADMIN.id, username: usernameValue },
      {
        role: USER_ROLE.STUDENT.id,
        $or: [{ username: usernameValue }, { participantId: codeValue }, { phoneNumber: identifier }],
      },
      {
        role: USER_ROLE.TEACHER.id,
        $or: [
          { username: usernameValue },
          { participantId: codeValue },
          { phoneNumber: identifier },
          { teacherCode: codeValue },
        ],
      },
    ],
  })
    .select("+password role rank status branchCode")
    .limit(MAX_LOGIN_CANDIDATES)
    .lean();

  return userDocuments.flatMap((userDocument) => {
    const parsedCandidate = loginCandidateSchema.safeParse({
      id: userDocument._id.toString(),
      role: userDocument.role,
      rank: userDocument.rank,
      status: userDocument.status,
      branchCode: userDocument.branchCode,
      passwordHash: userDocument.password,
    });

    if (!parsedCandidate.success) {
      logger.error("Login candidate has an invalid or incomplete record.", {
        userId: userDocument._id.toString(),
        invalidFields: parsedCandidate.error.issues.map((issue) => issue.path.map(String).join(".")),
      });
      return [];
    }

    return [parsedCandidate.data];
  });
}

export async function findExistingIdentities(input: {
  readonly usernames: readonly string[];
  readonly participantIds: readonly string[];
  readonly teacherCodes?: readonly string[];
}): Promise<ExistingIdentities> {
  await connectToDatabase();

  // sanitizeFilter aktif: operator seperti $in WAJIB dibungkus mongoose.trusted().
  const userDocuments = await User.find({
    $or: [
      { username: mongoose.trusted({ $in: [...input.usernames] }) },
      { participantId: mongoose.trusted({ $in: [...input.participantIds] }) },
      { teacherCode: mongoose.trusted({ $in: [...(input.teacherCodes ?? [])] }) },
    ],
  })
    .select("username participantId teacherCode")
    .lean();

  return {
    usernames: new Set(userDocuments.map((userDocument) => userDocument.username)),
    participantIds: new Set(userDocuments.map((userDocument) => userDocument.participantId)),
    teacherCodes: new Set(
      userDocuments.flatMap((userDocument) =>
        userDocument.teacherCode ? [userDocument.teacherCode] : [],
      ),
    ),
  };
}

export async function findAccountInScope(
  scope: AccountScope,
  accountId: string,
): Promise<ManagedAccount | null> {
  if (!isValidObjectId(accountId)) return null;

  await connectToDatabase();

  const userDocument = await User.findOne(buildScopedFilter(scope, accountId))
    .select("name role rank status branchCode")
    .lean();
  if (!userDocument) return null;

  const parsedAccount = managedAccountSchema.safeParse({
    ...userDocument,
    id: userDocument._id.toString(),
  });
  if (!parsedAccount.success) {
    logger.error("Managed account document is invalid.", {
      accountId,
      invalidFields: listInvalidFields(parsedAccount.error),
    });
    return null;
  }

  return parsedAccount.data;
}

/** `true` bila akun ada di scope dan diperbarui. Validator schema ikut dijalankan. */
export async function updateAccountInScope(
  scope: AccountScope,
  accountId: string,
  changes: AccountChanges,
): Promise<boolean> {
  if (!isValidObjectId(accountId)) return false;

  await connectToDatabase();

  const result = await User.updateOne(
    buildScopedFilter(scope, accountId),
    { $set: buildUpdateSet(changes) },
    { runValidators: true },
  );

  return result.matchedCount > 0;
}

export async function deleteAccountInScope(
  scope: AccountScope,
  accountId: string,
): Promise<boolean> {
  if (!isValidObjectId(accountId)) return false;

  await connectToDatabase();

  const result = await User.deleteOne(buildScopedFilter(scope, accountId));

  return result.deletedCount > 0;
}

export async function isLastActiveSuperAdmin(accountId: string): Promise<boolean> {
  if (!isValidObjectId(accountId)) return false;

  await connectToDatabase();

  const superAdminFilter = {
    role: USER_ROLE.ADMIN.id,
    branchCode: BRANCH_ID.CENTER,
    status: USER_STATUS.ACTIVE,
  };
  const [isTargetActiveSuperAdmin, otherCount] = await Promise.all([
    User.exists({ _id: accountId, ...superAdminFilter }),
    User.countDocuments({ ...superAdminFilter, _id: mongoose.trusted({ $ne: accountId }) }),
  ]);

  return isTargetActiveSuperAdmin !== null && otherCount === 0;
}

export async function findTeachers(
  branchFilter: BranchFilter,
): Promise<readonly TeacherListItem[]> {
  await connectToDatabase();

  const userDocuments = await User.find({ role: USER_ROLE.TEACHER.id, ...branchFilter })
    .select(TEACHER_LIST_FIELDS)
    .sort({ name: 1 })
    .lean();

  return userDocuments.flatMap((userDocument) => {
    const parsedItem = teacherListItemSchema.safeParse({
      ...userDocument,
      id: userDocument._id.toString(),
    });
    if (!parsedItem.success) {
      logger.error("Teacher document is invalid.", {
        userId: userDocument._id.toString(),
        invalidFields: listInvalidFields(parsedItem.error),
      });
      return [];
    }

    return [parsedItem.data];
  });
}

export async function findAdmins(): Promise<readonly AdminListItem[]> {
  await connectToDatabase();

  const userDocuments = await User.find({ role: USER_ROLE.ADMIN.id })
    .select(ADMIN_LIST_FIELDS)
    .sort({ name: 1 })
    .lean();

  return userDocuments.flatMap((userDocument) => {
    const parsedItem = adminListItemSchema.safeParse({
      ...userDocument,
      id: userDocument._id.toString(),
    });
    if (!parsedItem.success) {
      logger.error("Admin document is invalid.", {
        userId: userDocument._id.toString(),
        invalidFields: listInvalidFields(parsedItem.error),
      });
      return [];
    }

    return [parsedItem.data];
  });
}

/** Melempar error E11000 bila username, nomor peserta, atau kode pengajar sudah ada. */
export async function createUser(record: NewUserRecord): Promise<{ readonly id: string }> {
  await connectToDatabase();

  const createdUser = await User.create(toUserDocument(record));

  return { id: createdUser._id.toString() };
}

export async function createManyUsers(
  records: readonly NewUserRecord[],
): Promise<BulkInsertOutcome> {
  await connectToDatabase();

  try {
    const insertedUsers = await User.insertMany(records.map(toUserDocument), {
      ordered: false,
    });

    return { insertedCount: insertedUsers.length, hasConflict: false };
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;

    logger.warn("Bulk insert hit a duplicate key conflict.", {
      attemptedCount: records.length,
    });
    return { insertedCount: readInsertedCount(error), hasConflict: true };
  }
}

export async function findPasswordHashById(userId: string): Promise<string | null> {
  if (!isValidObjectId(userId)) return null;

  await connectToDatabase();

  const userDocument = await User.findById(userId).select("+password").lean();

  return userDocument?.password ?? null;
}

export interface TeacherSummary {
  readonly id: string;
  readonly name: string;
}

export async function findStudentProfileById(userId: string): Promise<StudentProfile | null> {
  if (!isValidObjectId(userId)) return null;

  await connectToDatabase();

  const userDocument = await User.findOne({ _id: userId, role: USER_ROLE.STUDENT.id })
    .select("name studentClass")
    .lean();
  if (!userDocument) return null;

  const parsedProfile = studentProfileSchema.safeParse(userDocument);
  if (!parsedProfile.success) {
    logger.error("Student document is invalid.", { userId });
    return null;
  }

  return parsedProfile.data;
}

export async function findStudentSummaries(
  userIds: readonly string[],
): Promise<ReadonlyMap<string, StudentProfile>> {
  const validIds = [...new Set(userIds.filter((userId) => isValidObjectId(userId)))];
  if (validIds.length === 0) return new Map();

  await connectToDatabase();

  const userDocuments = await User.find({ _id: mongoose.trusted({ $in: validIds }) })
    .select("name studentClass")
    .lean();

  return new Map(
    userDocuments.flatMap((userDocument) => {
      const parsedProfile = studentProfileSchema.safeParse(userDocument);
      return parsedProfile.success
        ? [[userDocument._id.toString(), parsedProfile.data] as const]
        : [];
    }),
  );
}

export async function findActiveTeacherInBranch(
  teacherId: string,
  branchCode: string,
): Promise<TeacherSummary | null> {
  if (!isValidObjectId(teacherId)) return null;

  await connectToDatabase();

  const userDocument = await User.findOne({
    _id: teacherId,
    role: USER_ROLE.TEACHER.id,
    status: USER_STATUS.ACTIVE,
    branchCode,
  })
    .select("name")
    .lean();

  return userDocument ? { id: userDocument._id.toString(), name: userDocument.name } : null;
}

export async function findActiveTeachersInBranch(
  branchCode: string,
): Promise<readonly TeacherSummary[]> {
  await connectToDatabase();

  const userDocuments = await User.find({
    role: USER_ROLE.TEACHER.id,
    status: USER_STATUS.ACTIVE,
    branchCode,
  })
    .select("name")
    .sort({ name: 1 })
    .lean();

  return userDocuments.map((userDocument) => ({
    id: userDocument._id.toString(),
    name: userDocument.name,
  }));
}

export async function findActiveStudentsInClass(input: {
  readonly branchCode: string;
  readonly studentClass: string;
}): Promise<readonly ClassStudent[]> {
  await connectToDatabase();

  const userDocuments = await User.find({
    role: USER_ROLE.STUDENT.id,
    status: USER_STATUS.ACTIVE,
    studentClass: input.studentClass,
    branchCode: input.branchCode,
  })
    .select("name participantId")
    .sort({ name: 1 })
    .lean();

  return userDocuments.map((userDocument) => ({
    id: userDocument._id.toString(),
    name: userDocument.name,
    participantId: userDocument.participantId,
  }));
}

/**
- Kode dicari lebih dulu (cocok persis, tanpa membedakan huruf besar-kecil agar kompatibel dengan
- data lama). Nama hanya dipakai bila diizinkan dan kode tidak ada yang cocok. Lebih dari satu
- kecocokan berarti ambigu, bukan memilih salah satu.
 */
export async function findTeacherByCodeOrName(input: {
  readonly keyword: string;
  readonly branchFilter: BranchFilter;
  readonly allowNameMatch: boolean;
}): Promise<TeacherLookup> {
  await connectToDatabase();

  const exactPattern = new RegExp(`^${escapeRegex(input.keyword)}$`, "i");
  const baseFilter = {
    role: USER_ROLE.TEACHER.id,
    status: USER_STATUS.ACTIVE,
    ...input.branchFilter,
  };

  const byCode = await User.find({ ...baseFilter, teacherCode: exactPattern })
    .select("name teacherCode branchCode")
    .limit(AMBIGUITY_PROBE_LIMIT)
    .lean();

  const codeLookup = toLookup(byCode.map(toCandidate));
  if (codeLookup !== null) return codeLookup;

  if (!input.allowNameMatch) return { status: "not_found" };

  const byName = await User.find({ ...baseFilter, name: exactPattern })
    .select("name teacherCode branchCode")
    .limit(AMBIGUITY_PROBE_LIMIT)
    .lean();

  return toLookup(byName.map(toCandidate)) ?? { status: "not_found" };
}

export async function incrementTotalExp(
  userId: string,
  amount: number,
  session?: ClientSession,
): Promise<void> {
  await connectToDatabase();

  await User.updateOne(
    { _id: userId },
    { $inc: { totalExp: amount } },
    session === undefined ? {} : { session },
  );
}

export async function findUserNameById(userId: string): Promise<string | null> {
  if (!isValidObjectId(userId)) return null;

  await connectToDatabase();

  const userDocument = await User.findById(userId).select("name").lean();

  return userDocument?.name ?? null;
}

export async function decrementTotalExp(
  userId: string,
  amount: number,
  session?: ClientSession,
): Promise<void> {
  await connectToDatabase();
  const options = session === undefined ? {} : { session };

  // 1) EXP cukup: kurangi.
  const reduced = await User.updateOne(
    { _id: userId, totalExp: mongoose.trusted({ $gte: amount }) },
    { $inc: { totalExp: -amount } },
    options,
  );
  if (reduced.matchedCount > 0) return;

  // 2) EXP lebih kecil dari jumlah itu (sebagian sudah terpakai): nolkan, jangan negatif.
  await User.updateOne(
    { _id: userId, totalExp: mongoose.trusted({ $lt: amount }) },
    { $set: { totalExp: 0 } },
    options,
  );
}

export interface LeaderboardCandidate {
  readonly id: string;
  readonly name: string;
  readonly studentClass: string | null;
}

/**
- Siswa AKTIF yang berhak tampil di klasemen, ditentukan lebih dulu sehingga agregasi sesi tidak
- perlu $lookup. Cabang dinilai dari cabang SISWA, jadi sesi lama berkode pusat tidak membocorkan
- siswa cabang lain.
 */
export async function findActiveStudentsForLeaderboard(input: {
  readonly branchFilter: BranchFilter;
  readonly studentClass: string | undefined;
}): Promise<readonly LeaderboardCandidate[]> {
  await connectToDatabase();

  const userDocuments = await User.find({
    role: USER_ROLE.STUDENT.id,
    status: USER_STATUS.ACTIVE,
    ...input.branchFilter,
    ...(input.studentClass !== undefined && { studentClass: input.studentClass }),
  })
    .select("name studentClass")
    .lean();

  return userDocuments.flatMap((userDocument) => {
    const parsedProfile = studentProfileSchema.safeParse(userDocument);

    if (!parsedProfile.success) {
      logger.error("Student document is invalid.", { userId: userDocument._id.toString() });
      return [];
    }

    return [
      {
        id: userDocument._id.toString(),
        name: parsedProfile.data.name,
        studentClass: parsedProfile.data.studentClass,
      },
    ];
  });
}

/** Setiap kunci field di sini dijaga tes terhadap schema User. */
export const CURRENT_USER_FIELDS =
  "name username participantId phoneNumber studentClass teacherCode branchCode role rank totalExp badges status createdAt updatedAt";
export const DASHBOARD_STUDENT_FIELDS = "name username participantId studentClass status branchCode";
export const PERSON_LABEL_FIELDS = "name teacherCode";
export const STUDENT_REPORT_FIELDS =
  "name participantId studentClass studyDays sessionHour totalExp badges branchCode";
export const TEACHER_REPORT_FIELDS =
  "name participantId teacherCode rank assignedClasses branchCode";

export interface CurrentUserProfile {
  readonly id: string;
  readonly name: string;
  readonly username: string;
  readonly participantId: string;
  readonly phoneNumber: string;
  readonly studentClass: string | null;
  readonly teacherCode: string | null;
  readonly branchCode: string;
  readonly role: UserRole;
  readonly rank: TeacherRank | null;
  readonly totalExp: number;
  readonly badges: readonly { readonly badgeId: string; readonly earnedAt: Date }[];
  readonly status: UserStatus;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface DashboardStudent {
  readonly id: string;
  readonly name: string;
  readonly username: string;
  readonly participantId: string;
  readonly studentClass: string | null;
  readonly status: UserStatus;
  readonly branchCode: string;
}

export interface PersonLabel {
  readonly name: string;
  readonly teacherCode: string | null;
}

export interface StudentReportProfile {
  readonly id: string;
  readonly name: string;
  readonly participantId: string;
  readonly studentClass: string | null;
  readonly studyDays: string | null;
  readonly sessionHour: string | null;
  readonly totalExp: number;
  readonly badgeCount: number;
  readonly branchCode: string;
}

export interface TeacherReportProfile {
  readonly id: string;
  readonly name: string;
  readonly participantId: string;
  readonly teacherCode: string | null;
  readonly rank: TeacherRank;
  readonly assignedClasses: readonly string[];
  readonly branchCode: string;
}

/** Profil milik pengguna yang sedang masuk, field yang dikirim ke klien dipilih eksplisit (tanpa hash dan metadata internal). */
export async function findCurrentUserProfile(userId: string): Promise<CurrentUserProfile | null> {
  if (!isValidObjectId(userId)) return null;

  await connectToDatabase();

  const userDocument = await User.findById(userId).select(CURRENT_USER_FIELDS).lean();
  if (!userDocument) return null;

  return {
    id: userDocument._id.toString(),
    name: userDocument.name,
    username: userDocument.username,
    participantId: userDocument.participantId,
    phoneNumber: userDocument.phoneNumber ?? "",
    studentClass: userDocument.studentClass ?? null,
    teacherCode: userDocument.teacherCode ?? null,
    branchCode: userDocument.branchCode,
    role: userDocument.role,
    rank: userDocument.rank ?? null,
    totalExp: userDocument.totalExp ?? 0,
    badges: (userDocument.badges ?? []).map((badge) => ({ badgeId: badge.badgeId, earnedAt: badge.earnedAt })),
    status: userDocument.status,
    createdAt: userDocument.createdAt,
    updatedAt: userDocument.updatedAt,
  };
}

/** Semua siswa (aktif maupun tidak) dalam cakupan cabang dan kelas. Kelas `null` berarti semua kelas. */
export async function findStudentsForDashboard(input: {
  readonly branchFilter: BranchFilter;
  readonly classes: readonly string[] | null;
}): Promise<readonly DashboardStudent[]> {
  await connectToDatabase();

  const userDocuments = await User.find({
    role: USER_ROLE.STUDENT.id,
    ...input.branchFilter,
    ...(input.classes !== null && {
      studentClass: mongoose.trusted({ $in: [...input.classes] }),
    }),
  })
    .select(DASHBOARD_STUDENT_FIELDS)
    .sort({ name: 1 })
    .lean();

  return userDocuments.map((userDocument) => ({
    id: userDocument._id.toString(),
    name: userDocument.name,
    username: userDocument.username,
    participantId: userDocument.participantId,
    studentClass: userDocument.studentClass ?? null,
    status: userDocument.status,
    branchCode: userDocument.branchCode,
  }));
}

export async function findPersonLabels(
  userIds: readonly string[],
): Promise<ReadonlyMap<string, PersonLabel>> {
  const validIds = [...new Set(userIds.filter((id) => isValidObjectId(id)))];
  if (validIds.length === 0) return new Map();

  await connectToDatabase();

  const userDocuments = await User.find({ _id: mongoose.trusted({ $in: validIds }) })
    .select(PERSON_LABEL_FIELDS)
    .lean();

  return new Map(
    userDocuments.map((userDocument) => [
      userDocument._id.toString(),
      { name: userDocument.name, teacherCode: userDocument.teacherCode ?? null },
    ]),
  );
}

export async function findStudentReportProfile(input: {
  readonly studentId: string;
  readonly branchFilter: BranchFilter;
}): Promise<StudentReportProfile | null> {
  if (!isValidObjectId(input.studentId)) return null;

  await connectToDatabase();

  const userDocument = await User.findOne({
    _id: input.studentId,
    role: USER_ROLE.STUDENT.id,
    ...input.branchFilter,
  })
    .select(STUDENT_REPORT_FIELDS)
    .lean();
  if (!userDocument) return null;

  return {
    id: userDocument._id.toString(),
    name: userDocument.name,
    participantId: userDocument.participantId,
    studentClass: userDocument.studentClass ?? null,
    studyDays: userDocument.studyDays ?? null,
    sessionHour: userDocument.sessionHour ?? null,
    totalExp: userDocument.totalExp ?? 0,
    badgeCount: Array.isArray(userDocument.badges) ? userDocument.badges.length : 0,
    branchCode: userDocument.branchCode,
  };
}

export async function findTeacherReportProfile(input: {
  readonly teacherId: string;
  readonly branchFilter: BranchFilter;
}): Promise<TeacherReportProfile | null> {
  if (!isValidObjectId(input.teacherId)) return null;

  await connectToDatabase();

  const userDocument = await User.findOne({
    _id: input.teacherId,
    role: USER_ROLE.TEACHER.id,
    ...input.branchFilter,
  })
    .select(TEACHER_REPORT_FIELDS)
    .lean();
  if (!userDocument) return null;

  return {
    id: userDocument._id.toString(),
    name: userDocument.name,
    participantId: userDocument.participantId,
    teacherCode: userDocument.teacherCode ?? null,
    rank: userDocument.rank ?? TEACHER_RANK.FREELANCE,
    assignedClasses: [...(userDocument.assignedClasses ?? [])],
    branchCode: userDocument.branchCode,
  };
}
