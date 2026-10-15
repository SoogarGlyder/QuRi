import "server-only";

import { connectToDatabase } from "@/core/infrastructure/database/mongodb";
import Schedule from "@/features/schedule/schedule.model";
import { isValidObjectId } from "@/shared/utils/validation.util";

export interface AttendanceSchedule {
  readonly id: string;
  readonly branchCode: string;
  readonly teacherId: string;
  readonly date: Date;
  readonly targetClass: string;
  readonly subjectName: string;
  readonly startTime: string;
  readonly endTime: string;
}

export async function findScheduleForAttendance(
  scheduleId: string,
): Promise<AttendanceSchedule | null> {
  if (!isValidObjectId(scheduleId)) return null;

  await connectToDatabase();

  const scheduleDocument = await Schedule.findById(scheduleId)
    .select("branchCode teacherId date targetClass subjectName startTime endTime")
    .lean();
  if (!scheduleDocument) return null;

  return {
    id: scheduleDocument._id.toString(),
    branchCode: scheduleDocument.branchCode,
    teacherId: scheduleDocument.teacherId.toString(),
    date: scheduleDocument.date,
    targetClass: scheduleDocument.targetClass,
    subjectName: scheduleDocument.subjectName,
    startTime: scheduleDocument.startTime,
    endTime: scheduleDocument.endTime,
  };
}