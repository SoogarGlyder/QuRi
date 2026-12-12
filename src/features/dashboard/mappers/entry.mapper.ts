import type { SessionRow, StaffAttendanceRow } from "@/features/attendance";
import type {
  ScheduleEntry,
  StudySessionEntry,
  TeacherAttendanceEntry,
} from "@/features/dashboard/types/dashboard.type";
import type { ScheduleRecord } from "@/features/schedule";
import type { PersonLabel } from "@/features/users";

export function toStudySessionEntry(
  row: SessionRow,
  companion: PersonLabel | undefined,
): StudySessionEntry {
  return {
    _id: row.id,
    ...(row.scheduleId !== null && { scheduleId: row.scheduleId }),
    sessionType: row.sessionType,
    status: row.status,
    notes: row.notes,
    subjectName: row.subjectName,
    companionTeacherId:
      row.companionTeacherId === null
        ? null
        : {
            _id: row.companionTeacherId,
            name: companion?.name ?? row.companionTeacherName ?? undefined,
            teacherCode: companion?.teacherCode ?? undefined,
          },
    startTime: row.startTime.toISOString(),
    endTime: row.endTime?.toISOString() ?? null,
    lateMinutes: row.lateMinutes,
    extraConsulMinutes: row.extraConsulMinutes,
    extraMinutes: row.extraConsulMinutes,
    testScore: row.testScore,
  };
}

export function toScheduleEntry(schedule: ScheduleRecord): ScheduleEntry {
  return {
    _id: schedule.id,
    targetClass: schedule.targetClass,
    date: schedule.date.toISOString(),
    subjectName: schedule.subjectName,
    teacherId: schedule.teacherId,
    teacherName: schedule.teacherName,
    teacherCode: schedule.teacherCode,
    startTime: schedule.startTime,
    endTime: schedule.endTime,
    meetingNumber: schedule.meetingNumber,
    chapter: schedule.chapter,
    subChapter: schedule.subChapter,
    boardGallery: schedule.boardGallery,
    groupPhoto: schedule.groupPhoto,
  };
}

export function toAttendanceEntry(row: StaffAttendanceRow): TeacherAttendanceEntry {
  const clockIn = row.clockIn.toISOString();
  const clockOut = row.clockOut?.toISOString() ?? null;

  return {
    _id: row.id,
    teacherName: row.teacherName,
    workDate: row.workDate,
    clockIn,
    clockOut,
    totalExtraMinutesDaily: row.totalExtraMinutesDaily,
    clockInTime: clockIn,
    clockOutTime: clockOut,
  };
}
