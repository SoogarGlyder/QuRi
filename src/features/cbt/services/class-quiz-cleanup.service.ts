import "server-only";

import { countAttemptsOfQuiz } from "@/features/cbt/repositories/quiz-attempt.repository";
import { countResultsOfQuiz } from "@/features/cbt/repositories/quiz-result.repository";
import { deleteClassQuiz, findClassQuizSummaryBySchedule } from "@/features/cbt/repositories/quiz.repository";

/** Kuis kelas jadwal itu sudah dimulai atau dikerjakan siswa? */
export async function hasClassQuizActivity(scheduleId: string): Promise<boolean> {
  const quiz = await findClassQuizSummaryBySchedule(scheduleId);
  if (quiz === null) return false;

  const [attempts, results] = await Promise.all([countAttemptsOfQuiz(quiz.id), countResultsOfQuiz(quiz.id)]);

  return attempts + results > 0;
}

/** Melepas kuis kelas milik jadwal yang dihapus. Aman dipanggil bila tidak ada kuis. */
export async function removeClassQuizOfSchedule(scheduleId: string): Promise<boolean> {
  const quiz = await findClassQuizSummaryBySchedule(scheduleId);

  return quiz === null ? false : deleteClassQuiz(quiz.id);
}