import "server-only";

import { connectToDatabase } from "@/core/infrastructure/database/mongodb";
import StudySession from "@/features/attendance/study-session.model";
import TeacherAttendance from "@/features/attendance/teacher-attendance.model";

export async function renameStudentInStudySessions(
  studentId: string,
  newName: string,
): Promise<number> {
  await connectToDatabase();
  const result = await StudySession.updateMany(
    { studentId },
    { $set: { studentName: newName } },
  );
  return result.modifiedCount;
}

export async function renameCompanionTeacherInStudySessions(
  teacherId: string,
  newName: string,
): Promise<number> {
  await connectToDatabase();
  const result = await StudySession.updateMany(
    { companionTeacherId: teacherId },
    { $set: { companionTeacherName: newName } },
  );
  return result.modifiedCount;
}

export async function renameTeacherInAttendance(
  teacherId: string,
  newName: string,
): Promise<number> {
  await connectToDatabase();
  const result = await TeacherAttendance.updateMany(
    { teacherId },
    { $set: { teacherName: newName } },
  );
  return result.modifiedCount;
}

export async function deleteStudySessionsOfStudent(studentId: string): Promise<number> {
  await connectToDatabase();
  const result = await StudySession.deleteMany({ studentId });
  return result.deletedCount;
}