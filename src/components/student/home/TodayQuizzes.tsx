"use client";

import { Award, CirclePlay, Clock, Gamepad2, Lock } from "lucide-react";
import { memo } from "react";

import { QUIZ_CARD_STATUS, type QuizCardStatus } from "@/features/cbt/constants/exam-ui.const";

export interface QuizItemDTO {
  readonly id: string;
  readonly title: string;
  readonly subjectName: string;
  readonly durationMinutes: number;
  readonly status: QuizCardStatus;
  readonly score?: number | string;
  readonly questionCount: number;
  /** Alasan terkunci (mis. "Absen kelas dulu"). */
  readonly lockedReason?: string;
}

interface TodayQuizzesProps {
  readonly quizList: readonly QuizItemDTO[];
  readonly onStartQuiz: (id: string) => void;
  readonly systemMessage?: string | null;
}

const STATUS_STYLE: Readonly<Record<QuizCardStatus, { readonly card: string; readonly icon: string }>> = {
  available: {
    card: "bg-white hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-brutal-blue",
    icon: "bg-blue-50 text-brutal-blue border-brutal-blue",
  },
  completed: { card: "bg-green-50 opacity-90", icon: "bg-green-50 text-green-600 border-green-600" },
  closed: { card: "border-dashed bg-slate-100 opacity-60 shadow-none", icon: "bg-slate-200 text-slate-500 border-slate-300" },
};

function QuizCardBody({ quiz }: { readonly quiz: QuizItemDTO }) {
  return (
    <div className="flex flex-col gap-3 p-4">
      <div className="flex w-full items-center gap-3">
        <div className={`shrink-0 rounded-xl border-2 p-2.5 ${STATUS_STYLE[quiz.status].icon}`}>
          <Gamepad2 size={18} aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className={`m-0 mb-1 truncate text-sm font-black uppercase text-brutal-black ${quiz.status === QUIZ_CARD_STATUS.CLOSED ? "text-slate-500 line-through" : ""}`}>
            {quiz.title}
          </h3>
          <p className="m-0 flex items-center gap-3 text-xs font-bold text-slate-500">
            <span className="truncate">{quiz.subjectName}</span>
            <span className="flex shrink-0 items-center gap-1">
              <Clock size={12} className="text-slate-400" aria-hidden="true" />
              {quiz.durationMinutes} Menit
            </span>
          </p>
        </div>
      </div>

      <div className="mt-1 flex w-full justify-end border-t border-slate-200 pt-3">
        {quiz.status === QUIZ_CARD_STATUS.AVAILABLE ? (
          <span className="flex w-full items-center justify-center gap-2 rounded-xl border-brutal border-brutal-black bg-brutal-blue py-2 text-xs font-black uppercase text-white shadow-brutal-sm">
            Mulai <CirclePlay size={13} aria-hidden="true" />
          </span>
        ) : null}
        {quiz.status === QUIZ_CARD_STATUS.CLOSED ? (
          <span className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-slate-300 bg-slate-200 py-2 text-xs font-black uppercase text-slate-500">
            <Lock size={12} aria-hidden="true" /> {quiz.lockedReason ?? "Terkunci"}
          </span>
        ) : null}
        {quiz.status === QUIZ_CARD_STATUS.COMPLETED ? (
          <span className="inline-flex items-center gap-1.5 rounded-xl border-2 border-green-800 bg-green-200 px-3 py-1.5 text-xs font-black uppercase tracking-wider text-green-800">
            <Award size={14} aria-hidden="true" /> Skor: {quiz.score ?? "Selesai"}
          </span>
        ) : null}
      </div>
    </div>
  );
}

const TodayQuizzes = memo(function TodayQuizzes({ quizList, onStartQuiz, systemMessage }: TodayQuizzesProps) {
  return (
    <section className="border-b-4 border-brutal-black py-6" aria-labelledby="today-quiz-title">
      <h2 id="today-quiz-title" className="mx-4 mb-4 flex items-center gap-2 text-base font-black uppercase text-brutal-black">
        <Gamepad2 className="text-brutal-blue" aria-hidden="true" /> Kuis Hari Ini
      </h2>

      {systemMessage ? (
        <p role="alert" className="mx-4 rounded-xl border-[3px] border-brutal-black bg-red-100 py-4 text-center text-sm font-black uppercase text-brutal-red shadow-brutal-sm">
          {systemMessage}
        </p>
      ) : null}

      {quizList.length === 0 && !systemMessage ? (
        <p className="mx-4 rounded-xl border-[3px] border-dashed border-slate-300 bg-slate-100 py-6 text-center text-sm font-extrabold uppercase text-slate-500">
          Yeay! Tidak ada kuis untukmu saat ini.
        </p>
      ) : null}

      {quizList.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-4 p-0 px-4">
          {quizList.map((quiz) => {
            const cardClass = `overflow-hidden rounded-2xl border-[3px] border-brutal-black shadow-brutal transition-all duration-100 ${STATUS_STYLE[quiz.status].card}`;

            return (
              <li key={quiz.id}>
                {quiz.status === QUIZ_CARD_STATUS.AVAILABLE ? (
                  <button type="button" onClick={() => onStartQuiz(quiz.id)} className={`${cardClass} block w-full cursor-pointer text-left`}>
                    <QuizCardBody quiz={quiz} />
                  </button>
                ) : (
                  <div className={`${cardClass} ${quiz.status === QUIZ_CARD_STATUS.CLOSED ? "cursor-not-allowed" : ""}`}>
                    <QuizCardBody quiz={quiz} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
});

export default TodayQuizzes;