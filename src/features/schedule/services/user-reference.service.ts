import "server-only";

import { connectToDatabase } from "@/core/infrastructure/database/mongodb";
import Schedule from "@/features/schedule/schedule.model";

export async function renameTeacherInSchedules(
  teacherId: string,
  newName: string,
): Promise<number> {
  await connectToDatabase();
  const result = await Schedule.updateMany(
    { teacherId },
    { $set: { teacherName: newName } },
  );
  return result.modifiedCount;
}