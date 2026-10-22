import "server-only";

import { STAFF_ATTENDANCE_ADMIN_LIMIT } from "@/features/attendance/constants/staff-attendance-admin.const";
import { MANUAL_STAFF_ATTENDANCE } from "@/features/attendance/constants/attendance.const";
import {
  createManualStaffRecord,
  deleteStaffRecordInBranches,
  findStaffAttendanceOfBranches,
  type DeletedStaffRecord,
} from "@/features/attendance/repositories/staff-attendance-admin.repository";
import type { StaffManualAttendanceInput } from "@/features/attendance/schemas/staff-attendance-admin.schema";
import {
  canManageStaffAttendance,
  checkManualStaffDate,
  resolveStaffBranchCodes,
  type StaffAdminActor,
} from "@/features/attendance/services/staff-attendance-admin-policy.service";
import { createLogger } from "@/core/observability/logger";
import { buildBranchFilter } from "@/features/auth/services/access-policy.service";
import { findPersonLabels, findTeacherReportProfile } from "@/features/users";
import { timeUtil } from "@/shared/utils/time.util";

const logger = createLogger("staff-attendance-admin.service");

export interface StaffAttendanceDTO {
  readonly _id: string;
  readonly teacherId: string;
  readonly teacherName: string;
  readonly teacherCode: string | null;
  readonly clockIn: string;
  readonly clockOut: string | null;
  readonly isManualInput: boolean;
  readonly manualNotes: string | null;
}

export type InjectOutcome =
  | { readonly status: "created"; readonly recordId: string; readonly branchCode: string }
  | {
      readonly status:
        | "denied"
        | "teacher_not_found"
        | "future_date"
        | "out_of_period"
        | "duplicate"
        | "invalid_time_config";
    };

export type RemoveOutcome =
  | { readonly status: "removed"; readonly deleted: DeletedStaffRecord }
  | { readonly status: "not_found" | "denied" };

export async function listStaffAttendance(
  actor: StaffAdminActor,
  period: { readonly month: number; readonly year: number },
): Promise<readonly StaffAttendanceDTO[] | null> {
  if (!canManageStaffAttendance(actor)) return null;

  const range = timeUtil.getCutoffMonthRange(timeUtil.getMonthMidpoint(period.month, period.year));
  const { rows, isTruncated } = await findStaffAttendanceOfBranches({
    branchCodes: resolveStaffBranchCodes(actor),
    range,
    limit: STAFF_ATTENDANCE_ADMIN_LIMIT.LIST_LIMIT,
  });
  if (isTruncated) {
    logger.warn("The staff attendance list was truncated.", { actorId: actor.userId, limit: STAFF_ATTENDANCE_ADMIN_LIMIT.LIST_LIMIT });
  }

  const labels = await findPersonLabels(rows.map(({ teacherId }) => teacherId));

  return rows.map((row) => ({
    _id: row.id,
    teacherId: row.teacherId,
    teacherName: labels.get(row.teacherId)?.name || row.teacherName || "Staf dihapus",
    teacherCode: labels.get(row.teacherId)?.teacherCode ?? null,
    clockIn: row.clockIn.toISOString(),
    clockOut: row.clockOut?.toISOString() ?? null,
    isManualInput: row.isManualInput,
    manualNotes: row.manualNotes,
  }));
}

/** Rekaman manual selalu lengkap (masuk dan pulang) pada jam bawaan Jakarta, dengan jejak audit. */
export async function injectManualStaffAttendance(
  actor: StaffAdminActor,
  input: StaffManualAttendanceInput,
  now: Date = new Date(),
): Promise<InjectOutcome> {
  if (!canManageStaffAttendance(actor)) return { status: "denied" };

  const dateCheck = checkManualStaffDate(input.date, timeUtil.getJakartaDateString(now));
  if (dateCheck === "future") return { status: "future_date" };
  if (dateCheck === "out_of_period") return { status: "out_of_period" };

  const clockIn = timeUtil.buildJakartaDateTime(input.date, MANUAL_STAFF_ATTENDANCE.ENTRY_TIME);
  const clockOut = timeUtil.buildJakartaDateTime(input.date, MANUAL_STAFF_ATTENDANCE.EXIT_TIME);
  if (clockIn === null || clockOut === null || clockOut <= clockIn) return { status: "invalid_time_config" };

  const teacher = await findTeacherReportProfile({
    teacherId: input.teacherId,
    branchFilter: buildBranchFilter(actor),
  });
  if (teacher === null) return { status: "teacher_not_found" };

  const outcome = await createManualStaffRecord({
    teacherId: teacher.id,
    teacherName: teacher.name,
    branchCode: teacher.branchCode,
    dateKey: input.date,
    clockIn,
    clockOut,
    notes: input.notes,
    inputtedById: actor.userId,
  });

  return outcome.status === "created"
    ? { status: "created", recordId: outcome.id, branchCode: teacher.branchCode }
    : { status: "duplicate" };
}

export async function removeStaffAttendance(actor: StaffAdminActor, recordId: string): Promise<RemoveOutcome> {
  if (!canManageStaffAttendance(actor)) return { status: "denied" };

  const deleted = await deleteStaffRecordInBranches({ recordId, branchCodes: resolveStaffBranchCodes(actor) });

  return deleted === null ? { status: "not_found" } : { status: "removed", deleted };
}