// class/QuizHistoryList.tsx
"use client";

import { FileSignature } from "lucide-react";

import PaginationBar from "@/components/ui/PaginationBar";
import { EMPTY_NOTE, PILL } from "@/components/ui/card-styles";
import { QUIZ_PASSING_SCORE } from "@/features/cbt/constants/exam-ui.const";
import { formatFullDate } from "@/shared/utils/display-date.util";

export interface QuizHistoryDataDTO {
  readonly _id: string;
  readonly quizId: string;
  readonly date: string;
  readonly score: number;
  readonly subjectName: string;
  readonly chapter: string;
}

interface QuizHistoryListProps {
  readonly rows: readonly QuizHistoryDataDTO[];
  readonly totalPages: number;
  readonly currentPage: number;
  readonly onPageChange: (page: number) => void;
  readonly onOpenDiscussion: (quizId: string) => void;
}

export default function QuizHistoryList({ rows, totalPages, currentPage, onPageChange, onOpenDiscussion }: QuizHistoryListProps) {
  return (
    <div className="border-b-4 border-brutal-black py-6">
      <p className="mb-4 px-4 text-sm font-black uppercase tracking-widest text-slate-500">Pilih kuis untuk melihat hasil dan pembahasan</p>

      {rows.length === 0 ? (
        <p className={EMPTY_NOTE}>Belum ada riwayat kuis pada periode ini.</p>
      ) : (
        <>
          <ul className="m-0 flex list-none flex-col gap-4 p-0 px-4">
            {rows.map((quiz) => (
              <li key={quiz._id}>
                <button
                  type="button"
                  onClick={() => onOpenDiscussion(quiz.quizId)}
                  aria-label={`Pembahasan kuis ${quiz.subjectName}, skor ${quiz.score}`}
                  className="flex w-full cursor-pointer flex-col gap-3 rounded-2xl border-[3px] border-green-600 bg-green-50 p-4 text-left shadow-brutal-green-soft transition-all duration-100 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-brutal-green-lg active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
                >
                  <span className="flex w-full items-center justify-between">
                    <span className="rounded-md bg-green-200 px-2 py-1 text-xs font-black uppercase text-green-800">{formatFullDate(quiz.date)}</span>
                    <span className={`${PILL} border-green-600 bg-white`}>
                      Skor: <strong className={quiz.score >= QUIZ_PASSING_SCORE ? "text-green-700" : "text-brutal-red"}>{quiz.score}</strong>
                    </span>
                  </span>
                  <span className="m-0 text-xl font-black uppercase tracking-tight text-green-800">{quiz.subjectName}</span>
                  <span className="flex w-fit items-center gap-1.5 rounded-lg border-2 border-dashed border-green-300 bg-white px-2 py-1 text-xs font-bold text-green-700">
                    <FileSignature className="shrink-0 text-green-600" size={13} aria-hidden="true" />
                    Bab: <span className="font-black text-green-900">{quiz.chapter || "-"}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {totalPages > 1 ? (
            <div className="mt-6 flex w-full justify-center">
              <PaginationBar totalPages={totalPages} currentPage={currentPage} onPageChange={onPageChange} />
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}