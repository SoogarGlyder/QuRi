import "server-only";
import mongoose, { isValidObjectId } from "mongoose";
import { cache } from "react";

import { connectToDatabase } from "@/core/infrastructure/database/mongodb";
import { isDuplicateKeyError } from "@/core/errors/error.util";
import { createLogger } from "@/core/lib/logger";
import { USER_ROLE, type UserRole, type UserStatus } from "@/features/users/constants/users.const";
import User from "@/features/users/models/user.model";
import {
  authSnapshotSchema,
  loginCandidateSchema,
  type AuthSnapshot,
  type LoginCandidate,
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
}

export interface ExistingIdentities {
  readonly usernames: ReadonlySet<string>;
  readonly participantIds: ReadonlySet<string>;
}

export interface BulkInsertOutcome {
  readonly insertedCount: number;
  readonly hasConflict: boolean;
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
      .select("role rank status branchCode assignedClasses")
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
}): Promise<ExistingIdentities> {
  await connectToDatabase();

  // sanitizeFilter aktif: operator seperti $in WAJIB dibungkus mongoose.trusted(),
  // jika tidak, filter diam-diam tidak pernah cocok.
  const userDocuments = await User.find({
    $or: [
      { username: mongoose.trusted({ $in: [...input.usernames] }) },
      { participantId: mongoose.trusted({ $in: [...input.participantIds] }) },
    ],
  })
    .select("username participantId")
    .lean();

  return {
    usernames: new Set(userDocuments.map((userDocument) => userDocument.username)),
    participantIds: new Set(userDocuments.map((userDocument) => userDocument.participantId)),
  };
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