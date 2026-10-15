import "server-only";
import mongoose from "mongoose";

import { isDuplicateKeyError } from "@/core/errors/error.util";
import { connectToDatabase } from "@/core/infrastructure/database/mongodb";
import TeacherAttendance from "@/features/attendance/teacher-attendance.model";
import type { DateRange } from "@/shared/utils/time.util";

export interface StaffLocationRecord {
  readonly lat: number;
  readonly lng: number;
  readonly accuracyMeters: number;
  readonly capturedAt: Date;
}

export interface StoredStaffRecord {
  readonly id: string;
  readonly clockIn: Date;
  readonly clockOut: Date | null;
}

export interface NewStaffRecord {
  readonly branchCode: string;
  readonly teacherId: string;
  readonly teacherName: string;
  readonly clockIn: Date;
  readonly workDate: string;
  readonly location: StaffLocationRecord | null;
}

export type CreateStaffRecordResult =
  | { readonly status: "created"; readonly id: string }
  | { readonly status: "duplicate" };

/**
 * Rekaman pertama hari itu. SEMENTARA: rekaman lama belum punya `workDate`, jadi rentang `clockIn`
 * ikut dicocokkan. Hapus cabang kedua setelah migrasi 002 dijalankan di semua environment.
 */
export async function findStaffRecordOfDay(input: {
  readonly teacherId: string;
  readonly workDate: string;
  readonly dayRange: DateRange;
}): Promise<StoredStaffRecord | null> {
  await connectToDatabase();

  const recordDocument = await TeacherAttendance.findOne({
    teacherId: input.teacherId,
    $or: [
      { workDate: input.workDate },
      { clockIn: mongoose.trusted({ $gte: input.dayRange.start, $lte: input.dayRange.end }) },
    ],
  })
    .select("clockIn clockOut")
    .sort({ clockIn: 1 })
    .lean();
  if (!recordDocument) return null;

  return {
    id: recordDocument._id.toString(),
    clockIn: recordDocument.clockIn,
    clockOut: recordDocument.clockOut ?? null,
  };
}

export async function createStaffRecord(input: NewStaffRecord): Promise<CreateStaffRecordResult> {
  await connectToDatabase();

  try {
    const createdRecord = await TeacherAttendance.create({
      branchCode: input.branchCode,
      teacherId: new mongoose.Types.ObjectId(input.teacherId),
      teacherName: input.teacherName,
      clockIn: input.clockIn,
      workDate: input.workDate,
      ...(input.location !== null && { clockInLocation: input.location }),
    });

    return { status: "created", id: createdRecord._id.toString() };
  } catch (error) {
    if (isDuplicateKeyError(error)) return { status: "duplicate" };
    throw error;
  }
}

/** Atomik: hanya satu pemanggil yang menutup rekaman yang masih terbuka (`clockOut: null`). */
export async function closeStaffRecord(input: {
  readonly recordId: string;
  readonly teacherId: string;
  readonly clockOut: Date;
  readonly location: StaffLocationRecord | null;
}): Promise<boolean> {
  await connectToDatabase();

  const result = await TeacherAttendance.updateOne(
    { _id: input.recordId, teacherId: input.teacherId, clockOut: null },
    {
      $set: {
        clockOut: input.clockOut,
        ...(input.location !== null && { clockOutLocation: input.location }),
      },
    },
  );

  return result.modifiedCount === 1;
}

/** Rekaman sebelum `before` yang tidak pernah ditutup. Hanya untuk log. */
export async function countOpenRecordsBefore(teacherId: string, before: Date): Promise<number> {
  await connectToDatabase();

  return TeacherAttendance.countDocuments({
    teacherId,
    clockOut: null,
    clockIn: mongoose.trusted({ $lt: before }),
  });
}