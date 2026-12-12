"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { ERROR_CODE } from "@/core/api/response.util";
import { submitQuiz, type QuizQuestionItemDTO } from "@/features/cbt/actions/quiz-execution.action";
import { EXAM_MESSAGE, EXAM_UI } from "@/features/cbt/constants/exam-ui.const";
import {
  buildSubmission,
  countUnanswered,
  toggleChoice,
  type AnswerMap,
  type AnswerValue,
} from "@/features/cbt/utils/exam-answers.util";
import { buildDraftKey, clearDraft, readDraft, writeDraft } from "@/features/cbt/utils/exam-draft.util";
import { secondsUntil } from "@/features/cbt/utils/exam-timer.util";

export type ExamPhase =
  | { readonly kind: "running" }
  | { readonly kind: "submitting" }
  | { readonly kind: "failed"; readonly message: string; readonly canRetry: boolean }
  | { readonly kind: "done"; readonly score: number; readonly exp: number }
  | { readonly kind: "timed_out" };

interface UseCbtExamOptions {
  readonly quizId: string;
  readonly questions: readonly QuizQuestionItemDTO[];
  /** Sisa waktu menurut SERVER saat soal diterima. */
  readonly remainingSeconds: number;
  readonly startedAt: string;
  readonly userId: string;
}

export function useCbtExam({ quizId, questions, remainingSeconds, startedAt, userId }: UseCbtExamOptions) {
  const draftKey = buildDraftKey({ quizId, startedAt, userId });
  const [initialDraft] = useState(() => readDraft(draftKey));

  const [answers, setAnswers] = useState<AnswerMap>(initialDraft?.answers ?? {});
  const [violations, setViolations] = useState(initialDraft?.violations ?? 0);
  const [activeIndex, setActiveIndex] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(remainingSeconds);
  const [phase, setPhase] = useState<ExamPhase>({ kind: "running" });
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [isWarningOpen, setIsWarningOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const answersRef = useRef(answers);
  const phaseRef = useRef(phase);
  const deadlineRef = useRef(0);
  const isSubmittingRef = useRef(false);

  useEffect(() => {
    answersRef.current = answers;
    phaseRef.current = phase;
  });

  const submit = useCallback(async (): Promise<void> => {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    setIsConfirmOpen(false);
    setIsWarningOpen(false);
    setPhase({ kind: "submitting" });

    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) throw new Error("offline");

      const response = await submitQuiz(
        quizId,
        buildSubmission(questions.map(({ _id }) => _id), answersRef.current),
      );

      if (response.ok && response.data) {
        clearDraft(draftKey);
        setPhase({ kind: "done", score: response.data.score, exp: response.data.exp });
      } else if (!response.ok && response.code === ERROR_CODE.TIMED_OUT) {
        clearDraft(draftKey);
        setPhase({ kind: "timed_out" });
      } else {
        setPhase({ kind: "failed", message: response.message || EXAM_MESSAGE.REFUSED, canRetry: false });
      }
    } catch {
      setPhase({ kind: "failed", message: EXAM_MESSAGE.NETWORK, canRetry: true });
    } finally {
      isSubmittingRef.current = false;
    }
  }, [quizId, questions, draftKey]);

  // Tenggat absolut dari jam monoton. Dihitung sekali saat ujian dipasang.
  useEffect(() => {
    deadlineRef.current = performance.now() + remainingSeconds * 1_000;
  }, [remainingSeconds]);

  // Hitung mundur dari tenggat (bukan "kurangi satu per detik"): tetap benar saat tab dibatasi peramban.
  // Tidak berhenti saat koneksi putus: server tetap menghitung.
  useEffect(() => {
    const tick = (): void => {
      const kind = phaseRef.current.kind;
      if (kind === "done" || kind === "timed_out") return;

      const left = secondsUntil(deadlineRef.current, performance.now());
      setSecondsLeft(left);
      if (left === 0 && kind === "running") void submit();
    };

    const interval = setInterval(tick, EXAM_UI.TICK_MS);
    document.addEventListener("visibilitychange", tick);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [submit]);

  // Kirim ulang otomatis begitu koneksi kembali.
  useEffect(() => {
    const handleOnline = (): void => {
      const current = phaseRef.current;
      if (current.kind === "failed" && current.canRetry) void submit();
    };

    window.addEventListener("online", handleOnline);

    return () => window.removeEventListener("online", handleOnline);
  }, [submit]);

  // Draf jawaban (bukan waktu: waktu milik server). Ditulis dengan jeda agar tidak menulis tiap ketukan.
  useEffect(() => {
    if (phase.kind === "done" || phase.kind === "timed_out") return;

    const timer = setTimeout(() => writeDraft(draftKey, { answers, violations }), EXAM_UI.DRAFT_SAVE_DELAY_MS);

    return () => clearTimeout(timer);
  }, [answers, violations, phase.kind, draftKey]);

  // Pencegah ringan (bukan penegak): hitungan pelanggaran ada di perangkat siswa.
  useEffect(() => {
    const handleVisibility = (): void => {
      if (!document.hidden || phaseRef.current.kind !== "running") return;

      const next = violations + 1;
      setViolations(next);
      if (next >= EXAM_UI.MAX_VIOLATIONS) void submit();
      else setIsWarningOpen(true);
    };
    const blockContextMenu = (event: Event): void => event.preventDefault();
    const blockCopy = (event: Event): void => {
      event.preventDefault();
      setNotice(EXAM_MESSAGE.COPY_BLOCKED);
    };
    const warnBeforeLeaving = (event: BeforeUnloadEvent): void => {
      if (phaseRef.current.kind === "running") event.preventDefault();
    };

    document.addEventListener("visibilitychange", handleVisibility);
    document.addEventListener("contextmenu", blockContextMenu);
    document.addEventListener("copy", blockCopy);
    window.addEventListener("beforeunload", warnBeforeLeaving);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      document.removeEventListener("contextmenu", blockContextMenu);
      document.removeEventListener("copy", blockCopy);
      window.removeEventListener("beforeunload", warnBeforeLeaving);
    };
  }, [violations, submit]);

  useEffect(() => {
    if (notice === null) return;

    const timer = setTimeout(() => setNotice(null), EXAM_UI.NOTICE_VISIBLE_MS);

    return () => clearTimeout(timer);
  }, [notice]);

  const setAnswer = useCallback((questionId: string, value: AnswerValue): void => {
    setAnswers((previous) => ({ ...previous, [questionId]: value }));
  }, []);

  const toggleAnswer = useCallback((questionId: string, label: string): void => {
    setAnswers((previous) => ({ ...previous, [questionId]: toggleChoice(previous[questionId], label) }));
  }, []);

  const lastIndex = questions.length - 1;

  return {
    phase,
    secondsLeft,
    answers,
    violations,
    activeIndex,
    notice,
    isConfirmOpen,
    isWarningOpen,
    unansweredCount: countUnanswered(questions.map(({ _id }) => _id), answers),
    setAnswer,
    toggleAnswer,
    goTo: (index: number): void => setActiveIndex(Math.min(Math.max(index, 0), lastIndex)),
    goNext: (): void => setActiveIndex((index) => Math.min(index + 1, lastIndex)),
    goPrevious: (): void => setActiveIndex((index) => Math.max(index - 1, 0)),
    requestFinish: (): void => setIsConfirmOpen(true),
    cancelFinish: (): void => setIsConfirmOpen(false),
    dismissWarning: (): void => setIsWarningOpen(false),
    submit,
  };
}