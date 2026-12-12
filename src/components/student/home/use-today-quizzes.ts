"use client";

import { useEffect, useState } from "react";

import { getDailyQuizBySchedule } from "@/features/cbt/actions/quiz-execution.action";
import { CBT_LIMIT } from "@/features/cbt/constants/cbt-limit.const";
import { HOME_UI_MESSAGE } from "@/features/dashboard/constants/home-ui-message.const";

export interface TodayQuiz {
  readonly scheduleId: string;
  readonly quizId: string;
  readonly title: string;
  readonly questionCount: number;
  readonly durationMinutes: number;
  readonly hasSubmitted: boolean;
  readonly score: number | null;
}

const NO_QUIZZES: readonly TodayQuiz[] = [];

/** Satu pengecekan per jadwal hari ini (paralel). Kegagalan ditampilkan, tidak dibuang diam-diam. */
export function useTodayQuizzes(scheduleIds: readonly string[]) {
  const idsKey = scheduleIds.join(",");
  const [quizzes, setQuizzes] = useState<readonly TodayQuiz[]>(NO_QUIZZES);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (idsKey === "") return;

    let isCancelled = false;
    const ids = idsKey.split(",");

    void Promise.all(
      ids.map(async (scheduleId): Promise<{ readonly quiz: TodayQuiz | null; readonly failed: boolean }> => {
        try {
          const response = await getDailyQuizBySchedule(scheduleId);
          const data = response.data;
          if (!response.ok) return { quiz: null, failed: true };
          if (!data?.isAvailable || data.quizId === undefined) return { quiz: null, failed: false };

          return {
            failed: false,
            quiz: {
              scheduleId,
              quizId: data.quizId,
              title: data.title ?? "Kuis Kelas",
              questionCount: data.questionsCount ?? 0,
              durationMinutes: data.duration ?? CBT_LIMIT.DEFAULT_DURATION_MINUTES,
              hasSubmitted: data.hasSubmitted === true,
              score: data.score ?? null,
            },
          };
        } catch {
          return { quiz: null, failed: true };
        }
      }),
    ).then((results) => {
      if (isCancelled) return;

      setQuizzes(results.flatMap(({ quiz }) => (quiz === null ? [] : [quiz])));
      setError(results.some(({ failed }) => failed) ? HOME_UI_MESSAGE.QUIZ_LOAD_FAILED : null);
    });

    return () => {
      isCancelled = true;
    };
  }, [idsKey, reloadToken]);

  return {
    quizzes: idsKey === "" ? NO_QUIZZES : quizzes,
    error: idsKey === "" ? null : error,
    reload: (): void => setReloadToken((token) => token + 1),
  };
}