import "server-only";

import {
  SESSION_NOTE,
} from "@/features/attendance/constants/attendance-message.const";
import { SESSION_STATUS } from "@/features/attendance/constants/attendance.const";
import {
  findSessionById,
  transitionOngoingSession,
  upsertManualAttendance,
} from "@/features/attendance/repositories/study-session.repository";
import type { ManualAttendanceInput } from "@/features/attendance/schemas/attendance.schema";
import { addMinutes } from "@/features/attendance/services/scan-policy.service";
import type { BranchFilter } from "@/features/auth/services/access-policy.service";
import { findScheduleForAttendance } from "@/features/schedule";
import { findAccountInScope } from "@/features/users";
import { USER_ROLE } from "@/features/users/constants/users.const";
import { timeUtil } from "@/shared/utils/time.util";

export interface AttendanceAdmin {
  readonly userId: string;
  readonly branchFilter: BranchFilter;
}

export type ManualAttendanceOutcome =
  | { readonly status: "recorded"; readonly wasCreated: boolean }
  | {
      readonly status:
        | "student_not_found"
        | "schedule_not_found"
        | "branch_mismatch"
        | "invalid_schedule_time";
    };

export type ForceStopOutcome =
  | { readonly status: "stopped"; readonly isPenalty: boolean }
  | { readonly status: "not_found" | "not_running" | "duration_exceeds_elapsed" };

export async function recordManualAttendance(
  admin: AttendanceAdmin,
  input: ManualAttendanceInput,
): Promise<ManualAttendanceOutcome> {
  const student = await findAccountInScope(
    { role: USER_ROLE.STUDENT.id, branchFilter: admin.branchFilter },
    input.studentId,
  );
  if (student === null) return { status: "student_not_found" };

  const schedule = await findScheduleForAttendance(input.scheduleId);
  if (schedule === null) return { status: "schedule_not_found" };
  if (schedule.branchCode !== student.branchCode) return { status: "branch_mismatch" };

  const dateKey = timeUtil.getJakartaDateString(schedule.date);
  const startsAt = timeUtil.buildJakartaDateTime(dateKey, schedule.startTime);
  const endsAt = timeUtil.buildJakartaDateTime(dateKey, schedule.endTime);
  if (startsAt === null || endsAt === null) return { status: "invalid_schedule_time" };

  const { wasCreated } = await upsertManualAttendance({
    branchCode: student.branchCode,
    studentId: student.id,
    studentName: student.name,
    scheduleId: schedule.id,
    subjectName: schedule.subjectName,
    startTime: startsAt,
    // Hadir manual dihitung sepanjang jadwal; status lain tidak punya durasi.
    endTime: input.status === SESSION_STATUS.COMPLETED.id ? endsAt : startsAt,
    status: input.status,
    notes: input.notes,
  });

  return { status: "recorded", wasCreated };
}

/** Hanya sesi yang sedang berjalan. Cabang dinilai dari siswa (bukan dari branchCode sesi yang bisa usang). */
export async function forceStopSession(
  admin: AttendanceAdmin,
  input: { readonly sessionId: string; readonly durationMinutes: number },
  now: Date = new Date(),
): Promise<ForceStopOutcome> {
  const session = await findSessionById(input.sessionId);
  if (session === null) return { status: "not_found" };

  const student = await findAccountInScope(
    { role: USER_ROLE.STUDENT.id, branchFilter: admin.branchFilter },
    session.studentId,
  );
  if (student === null) return { status: "not_found" };

  if (session.status !== SESSION_STATUS.ONGOING.id) return { status: "not_running" };

  const endTime = addMinutes(session.startTime, input.durationMinutes);
  if (endTime.getTime() > now.getTime()) return { status: "duration_exceeds_elapsed" };

  const isPenalty = input.durationMinutes === 0;
  const wasStopped = await transitionOngoingSession(session.id, session.studentId, {
    status: isPenalty ? SESSION_STATUS.PENALTY.id : SESSION_STATUS.COMPLETED.id,
    endTime,
    earnedExp: 0,
    notes: isPenalty
      ? SESSION_NOTE.FORCE_STOPPED_PENALTY
      : SESSION_NOTE.FORCE_STOPPED(input.durationMinutes),
  });

  return wasStopped ? { status: "stopped", isPenalty } : { status: "not_running" };
}