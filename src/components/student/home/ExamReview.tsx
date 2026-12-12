"use client";

import { X } from "lucide-react";
import { useId, useState } from "react";

import CbtQuestionPaper from "@/components/student/home/CbtQuestionPaper";
import Dialog from "@/components/ui/Dialog";
import type { ExplanationQuestionItemDTO } from "@/features/cbt/actions/quiz-execution.action";
import { normalizeReviewAnswer } from "@/features/cbt/utils/exam-answers.util";

interface ExamReviewProps {
  readonly title: string;
  readonly questions: readonly ExplanationQuestionItemDTO[];
  readonly studentAnswers: readonly (string | readonly string[])[];
  readonly onClose: () => void;
}

const NOOP = (): void => undefined;

function toList(value: string | readonly string[] | undefined): readonly string[] {
  if (value === undefined) return [];

  return typeof value === "string" ? [value] : value;
}

/** Pembahasan baca-saja: tanpa pewaktu, anti-curang, atau penyimpanan. */
export default function ExamReview({ title, questions, studentAnswers, onClose }: ExamReviewProps) {
  const titleId = useId();
  const [activeIndex, setActiveIndex] = useState(0);
  const question = questions[activeIndex];
  const lastIndex = questions.length - 1;

  return (
    <Dialog
      isOpen
      onClose={onClose}
      labelledBy={titleId}
      backdropClassName="fixed inset-0 overflow-y-auto bg-slate-900/95"
      panelClassName="min-h-full outline-none"
    >
      <header className="sticky top-0 z-10 flex items-center justify-between border-b-4 border-brutal-blue bg-brutal-black px-5 py-3 text-white">
        <h2 id={titleId} className="truncate text-sm font-black uppercase tracking-wide">Pembahasan: {title}</h2>
        <button type="button" onClick={onClose} aria-label="Tutup pembahasan" className="rounded-lg border-2 border-white p-1.5">
          <X size={18} aria-hidden="true" />
        </button>
      </header>

      {question !== undefined ? (
        <CbtQuestionPaper
          question={question}
          number={activeIndex + 1}
          total={questions.length}
          answer={normalizeReviewAnswer(question.questionType, studentAnswers[activeIndex] ?? "")}
          isReadOnly
          review={{
            correctAnswers: toList(question.correctAnswers),
            explanation: question.explanation ?? null,
            isCorrect: question.isCorrect ?? null,
          }}
          onSelect={NOOP}
          onToggle={NOOP}
          onText={NOOP}
          onPrevious={() => setActiveIndex((index) => Math.max(index - 1, 0))}
          onNext={() => setActiveIndex((index) => Math.min(index + 1, lastIndex))}
        />
      ) : null}
    </Dialog>
  );
}