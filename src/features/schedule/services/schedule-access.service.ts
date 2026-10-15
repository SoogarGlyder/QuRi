import { BRANCH_ID } from "@/features/users/constants/branch.const";
import { USER_ROLE } from "@/features/users/constants/users.const";
import { SCHEDULE_MESSAGE } from "@/features/schedule/constants/schedule-message.const";
import { findScheduleById } from "@/features/schedule/repositories/schedule.repository";

interface AuthLike {
  readonly userId: string;
  readonly role: string;
  readonly branchCode: string | null;
}

/** Bentuk lama yang dipakai pemanggil (cbt): `_id` string dan `teacherId` berbentuk objek terpopulasi. */
export interface LegacyScheduleAccessRecord {
  readonly _id: string;
  readonly branchCode: string;
  readonly targetClass: string;
  readonly date: Date;
  readonly subjectName: string;
  readonly meetingNumber: number;
  readonly startTime: string;
  readonly endTime: string;
  readonly teacherName: string;
  readonly teacherCode: string;
  readonly chapter: string | null;
  readonly subChapter: string | null;
  readonly teacherId: { readonly _id: string; readonly branchCode: string };
}

type ScheduleAccessResult =
  | { readonly ok: true; readonly schedule: LegacyScheduleAccessRecord }
  | { readonly ok: false; readonly error: string };

async function loadLegacyRecord(scheduleId: string): Promise<LegacyScheduleAccessRecord | null> {
  const schedule = await findScheduleById(scheduleId);
  if (schedule === null) return null;

  return {
    _id: schedule.id,
    branchCode: schedule.branchCode,
    targetClass: schedule.targetClass,
    date: schedule.date,
    subjectName: schedule.subjectName,
    meetingNumber: schedule.meetingNumber,
    startTime: schedule.startTime,
    endTime: schedule.endTime,
    teacherName: schedule.teacherName,
    teacherCode: schedule.teacherCode,
    chapter: schedule.chapter,
    subChapter: schedule.subChapter,
    teacherId: { _id: schedule.teacherId, branchCode: schedule.branchCode },
  };
}

/** @deprecated Gunakan schedule-policy.service (canManageSchedule, canWriteJournal). */
export async function ensureScheduleBranchAccess(
  scheduleId: string,
  branchCode: string,
): Promise<ScheduleAccessResult> {
  const schedule = await loadLegacyRecord(scheduleId);
  if (schedule === null) return { ok: false, error: SCHEDULE_MESSAGE.NOT_FOUND };

  if (branchCode !== BRANCH_ID.CENTER && schedule.branchCode !== branchCode) {
    return { ok: false, error: "Akses Ditolak: Data ini berasal dari cabang lain." };
  }

  return { ok: true, schedule };
}

/** @deprecated Gunakan schedule-policy.service (canReadJournal, canWriteJournal). */
export async function ensureScheduleTeacherAccess(
  scheduleId: string,
  auth: AuthLike,
): Promise<ScheduleAccessResult> {
  const schedule = await loadLegacyRecord(scheduleId);
  if (schedule === null) return { ok: false, error: SCHEDULE_MESSAGE.NOT_FOUND };

  if (auth.role === USER_ROLE.ADMIN.id) {
    const isOtherBranch =
      auth.branchCode !== null &&
      auth.branchCode !== "" &&
      auth.branchCode !== BRANCH_ID.CENTER &&
      schedule.branchCode !== auth.branchCode;

    if (isOtherBranch) return { ok: false, error: "Akses Ditolak: Kelas ini berasal dari cabang lain." };
  } else if (schedule.teacherId._id !== auth.userId) {
    return { ok: false, error: "Akses Ditolak: Ini bukan kelas Anda." };
  }

  return { ok: true, schedule };
}