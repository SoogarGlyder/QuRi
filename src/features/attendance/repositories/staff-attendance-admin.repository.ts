import "server-only";
import mongoose from "mongoose";

import { isDuplicateKeyError } from "@/core/errors/error.util";
import { connectToDatabase } from "@/core/infrastructure/database/mongodb";
import TeacherAttendance from "@/features/attendance/teacher-attendance.model";
import { timeUtil, type DateRange } from "@/shared/utils/time.util";
import { isValidObjectId } from "@/shared/utils/validation.util";

/** Setiap kunci field di sini dijaga tes terhadap schema model. */
export const STAFF_ADMIN_FIELDS = "teacherId teacherName clockIn clockOut workDate isManualInput manualNotes";

export interface StaffAdminRow {
  readonly id: string;
  readonly teacherId: string;
  readonly teacherName: string;
  readonly clockIn: Date;
  readonly clockOut: Date | null;
  readonly isManualInput: boolean;
  readonly manualNotes: string | null;
}

export interface NewManualStaffRecord {
  readonly teacherId: string;
  readonly teacherName: string;
  readonly branchCode: string;
  readonly dateKey: string;
  readonly clockIn: Date;
  readonly clockOut: Date;
  readonly notes: string | null;
  readonly inputtedById: string;
}

export type CreateManualOutcome =
  | { readonly status: "created"; readonly id: string }
  | { readonly status: "duplicate" };

export interface DeletedStaffRecord {
  readonly teacherId: string;
  readonly clockIn: Date;
  readonly isManualInput: boolean;
}

interface StaffAdminDocument {
  readonly _id: mongoose.Types.ObjectId;
  readonly teacherId: mongoose.Types.ObjectId;
  readonly teacherName: string;
  readonly clockIn: Date;
  readonly clockOut?: Date | null;
  readonly isManualInput?: boolean;
  readonly manualNotes?: string | null;
}

function toRow(document: StaffAdminDocument): StaffAdminRow {
  return {
    id: document._id.toString(),
    teacherId: document.teacherId.toString(),
    teacherName: document.teacherName,
    clockIn: document.clockIn,
    clockOut: document.clockOut ?? null,
    isManualInput: document.isManualInput === true,
    manualNotes: document.manualNotes ?? null,
  };
}

export async function findStaffAttendanceOfBranches(input: {
  readonly branchCodes: readonly string[];
  readonly range: DateRange;
  readonly limit: number;
}): Promise<{ readonly rows: readonly StaffAdminRow[]; readonly isTruncated: boolean }> {
  await connectToDatabase();

  const documents: StaffAdminDocument[] = await TeacherAttendance.find({
    branchCode: mongoose.trusted({ $in: [...input.branchCodes] }),
    clockIn: mongoose.trusted({ $gte: input.range.start, $lte: input.range.end }),
  })
    .select(STAFF_ADMIN_FIELDS)
    .sort({ clockIn: -1 })
    .limit(input.limit + 1)
    .lean();

  return { rows: documents.slice(0, input.limit).map(toRow), isTruncated: documents.length > input.limit };
}

/** Pra-cek mencakup baris lama tanpa `workDate`. Indeks unik {teacherId, workDate} menjaga balapan. */
export async function createManualStaffRecord(input: NewManualStaffRecord): Promise<CreateManualOutcome> {
  await connectToDatabase();

  const { start, end } = timeUtil.getDayRange(input.dateKey);
  const existing = await TeacherAttendance.exists({
    teacherId: input.teacherId,
    $or: [{ workDate: input.dateKey }, { clockIn: mongoose.trusted({ $gte: start, $lte: end }) }],
  });
  if (existing !== null) return { status: "duplicate" };

  try {
    const created = await TeacherAttendance.create({
      teacherId: new mongoose.Types.ObjectId(input.teacherId),
      teacherName: input.teacherName,
      branchCode: input.branchCode,
      workDate: input.dateKey,
      clockIn: input.clockIn,
      clockOut: input.clockOut,
      isManualInput: true,
      manualNotes: input.notes,
      inputtedById: new mongoose.Types.ObjectId(input.inputtedById),
    });

    return { status: "created", id: created._id.toString() };
  } catch (error) {
    if (isDuplicateKeyError(error)) return { status: "duplicate" };
    throw error;
  }
}

export async function deleteStaffRecordInBranches(input: {
  readonly recordId: string;
  readonly branchCodes: readonly string[];
}): Promise<DeletedStaffRecord | null> {
  if (!isValidObjectId(input.recordId)) return null;

  await connectToDatabase();

  const deleted = await TeacherAttendance.findOneAndDelete(
    { _id: input.recordId, branchCode: mongoose.trusted({ $in: [...input.branchCodes] }) },
    { projection: { teacherId: 1, clockIn: 1, isManualInput: 1 } },
  ).lean();

  return deleted
    ? { teacherId: deleted.teacherId.toString(), clockIn: deleted.clockIn, isManualInput: deleted.isManualInput === true }
    : null;
}