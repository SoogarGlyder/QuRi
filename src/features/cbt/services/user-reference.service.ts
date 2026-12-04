import "server-only";

import { connectToDatabase } from "@/core/infrastructure/database/mongodb";
import QuestionBank from "@/features/cbt/models/question-bank.model";
import QuizAttempt from "@/features/cbt/models/quiz-attempt.model"; // <-- Tambahkan import ini (sesuaikan path foldernya jika berbeda)
import QuizResult from "@/features/cbt/models/quiz-result.model";
import Quiz from "@/features/cbt/models/quiz.model";

export async function renameStudentInQuizResults(studentId: string, newName: string): Promise<number> {
  await connectToDatabase();
  const result = await QuizResult.updateMany({ studentId }, { $set: { studentName: newName } });
  return result.modifiedCount;
}

export async function renameCreatorInQuizzes(creatorId: string, newName: string): Promise<number> {
  await connectToDatabase();
  const result = await Quiz.updateMany({ creatorId }, { $set: { creatorName: newName } });
  return result.modifiedCount;
}

export async function renameCreatorInQuestionBanks(creatorId: string, newName: string): Promise<number> {
  await connectToDatabase();
  const result = await QuestionBank.updateMany({ creatorId }, { $set: { creatorName: newName } });
  return result.modifiedCount;
}

export async function deleteQuizDataOfStudent(studentId: string): Promise<{ results: number; attempts: number }> {
  await connectToDatabase();

  const [results, attempts] = await Promise.all([
    QuizResult.deleteMany({ studentId }),
    QuizAttempt.deleteMany({ studentId }),
  ]);

  return { results: results.deletedCount, attempts: attempts.deletedCount };
}