"use client";

import { CheckCheck, ChevronLeft, ChevronRight, CircleCheck, CircleX, Lightbulb } from "lucide-react";
import { memo, useId } from "react";

import RichContent from "@/components/ui/RichContent";
import type { QuizQuestionItemDTO } from "@/features/cbt/actions/quiz-execution.action";
import { CBT_LIMIT } from "@/features/cbt/constants/cbt-limit.const";
import { QUESTION_TYPE } from "@/features/cbt/constants/cbt.const";
import { EXAM_MESSAGE } from "@/features/cbt/constants/exam-ui.const";
import { selectedLabels, type AnswerValue } from "@/features/cbt/utils/exam-answers.util";

export interface QuestionReview {
  readonly correctAnswers: readonly string[];
  readonly explanation: string | null;
  readonly isCorrect: boolean | null;
}

interface CbtQuestionPaperProps {
  readonly question: QuizQuestionItemDTO;
  readonly number: number;
  readonly total: number;
  readonly answer: AnswerValue | undefined;
  readonly isReadOnly: boolean;
  readonly review?: QuestionReview;
  readonly onSelect: (questionId: string, label: string) => void;
  readonly onToggle: (questionId: string, label: string) => void;
  readonly onText: (questionId: string, text: string) => void;
  readonly onPrevious: () => void;
  readonly onNext: () => void;
  readonly onFinish?: () => void;
}

type OptionTone = "default" | "correct" | "wrong";

const OPTION_TONE_CLASS: Readonly<Record<OptionTone, string>> = {
  default:
    "bg-white has-[input:checked]:-translate-x-0.5 has-[input:checked]:-translate-y-0.5 has-[input:checked]:bg-blue-50 has-[input:checked]:shadow-brutal-blue",
  correct: "border-green-600 bg-green-50 shadow-brutal-green",
  wrong: "border-brutal-red bg-red-50 shadow-brutal-danger",
};

const BADGE_TONE_CLASS: Readonly<Record<OptionTone, string>> = {
  default: "bg-slate-200 text-brutal-black peer-checked:bg-brutal-blue peer-checked:text-white",
  correct: "bg-green-600 text-white",
  wrong: "bg-brutal-red text-white",
};

const NAV_BUTTON_CLASS =
  "brutal-btn flex items-center justify-center gap-2 border-[3px] py-3 text-sm shadow-brutal-sm active:translate-y-0.5";

interface ChoiceOptionProps {
  readonly type: "radio" | "checkbox";
  readonly name: string;
  readonly label: string;
  readonly html: string;
  readonly isChecked: boolean;
  readonly isDisabled: boolean;
  readonly tone: OptionTone;
  readonly onChange: () => void;
}

const ChoiceOption = memo(function ChoiceOption({
  type, name, label, html, isChecked, isDisabled, tone, onChange,
}: ChoiceOptionProps) {
  return (
    <label
      className={`flex items-center gap-4 rounded-xl border-[3px] border-brutal-black p-4 transition-all focus-within:outline-4 focus-within:outline-offset-2 focus-within:outline-brutal-blue ${
        isDisabled ? "cursor-default" : "cursor-pointer hover:bg-slate-50"
      } ${OPTION_TONE_CLASS[tone]}`}
    >
      <input type={type} name={name} checked={isChecked} disabled={isDisabled} onChange={onChange} className="peer sr-only" />
      <span
        aria-hidden="true"
        className={`flex size-10 shrink-0 items-center justify-center rounded-lg border-2 border-brutal-black text-lg font-black ${BADGE_TONE_CLASS[tone]}`}
      >
        {label}
      </span>
      <RichContent html={html} className="flex-1 text-base font-bold text-brutal-black" />
      {tone === "correct" ? (
        <>
          <CircleCheck className="shrink-0 text-green-600" size={22} aria-hidden="true" />
          <span className="sr-only">Jawaban benar</span>
        </>
      ) : null}
      {tone === "wrong" ? (
        <>
          <CircleX className="shrink-0 text-brutal-red" size={22} aria-hidden="true" />
          <span className="sr-only">Jawabanmu (salah)</span>
        </>
      ) : null}
    </label>
  );
});

const CbtQuestionPaper = memo(function CbtQuestionPaper({
  question, number, total, answer, isReadOnly, review, onSelect, onToggle, onText, onPrevious, onNext, onFinish,
}: CbtQuestionPaperProps) {
  const uid = useId();
  const textId = `${uid}-text`;
  const groupName = `${uid}-options`;
  const selected = selectedLabels(answer);
  const type = question.questionType;
  const isLast = number === total;

  const toneOf = (label: string): OptionTone => {
    if (review === undefined) return "default";
    if (review.correctAnswers.includes(label)) return "correct";

    return selected.includes(label) ? "wrong" : "default";
  };

  const renderChoices = (inputType: "radio" | "checkbox") => (
    <div role={inputType === "radio" ? "radiogroup" : "group"} aria-labelledby={textId} className="mb-8 flex flex-col gap-4">
      {inputType === "checkbox" ? <p className="text-sm font-black text-slate-600">Pilih satu atau lebih jawaban.</p> : null}
      {question.options.map((option) => (
        <ChoiceOption
          key={option.label}
          type={inputType}
          name={groupName}
          label={option.label ?? ""}
          html={option.text ?? ""}
          isChecked={selected.includes(option.label ?? "")}
          isDisabled={isReadOnly}
          tone={toneOf(option.label ?? "")}
          onChange={() =>
            inputType === "radio" ? onSelect(question._id, option.label ?? "") : onToggle(question._id, option.label ?? "")
          }
        />
      ))}
    </div>
  );

  const renderAnswerArea = () => {
    switch (type) {
      case QUESTION_TYPE.MULTIPLE_CHOICE:
      case QUESTION_TYPE.TRUE_FALSE:
        return renderChoices("radio");
      case QUESTION_TYPE.COMPLEX_MULTIPLE_CHOICE:
        return renderChoices("checkbox");
      case QUESTION_TYPE.SHORT_ANSWER:
        return (
          <div className="mb-8 flex flex-col gap-3">
            <label htmlFor={`${uid}-input`} className="sr-only">
              Jawaban untuk soal nomor {number}
            </label>
            <input
              id={`${uid}-input`}
              type="text"
              autoComplete="off"
              spellCheck={false}
              maxLength={CBT_LIMIT.MAX_ANSWER_LENGTH}
              placeholder="Ketik jawaban Anda..."
              value={typeof answer === "string" ? answer : ""}
              readOnly={isReadOnly}
              onChange={(event) => onText(question._id, event.target.value)}
              className="w-full rounded-xl border-[3px] border-brutal-black p-5 text-lg font-black text-brutal-black outline-none transition-all placeholder:text-slate-400 read-only:cursor-default read-only:bg-slate-100 focus:bg-blue-50 focus:shadow-brutal"
            />
            {review !== undefined && review.correctAnswers.length > 0 ? (
              <p className="flex items-center gap-2 rounded-xl border-[3px] border-green-600 bg-green-50 p-4 text-sm font-black text-green-800">
                <CircleCheck className="shrink-0 text-green-600" size={20} aria-hidden="true" />
                Jawaban benar: {review.correctAnswers.join(", ")}
              </p>
            ) : null}
          </div>
        );
      default:
        return <p className="mb-8 rounded-xl border-[3px] border-brutal-black bg-yellow-100 p-4 font-black">{EXAM_MESSAGE.UNKNOWN_TYPE}</p>;
    }
  };

  return (
    <section
      aria-label={`Soal nomor ${number} dari ${total}`}
      className="mx-auto mt-4 mb-8 flex w-full max-w-[800px] flex-col rounded-2xl border-[3px] border-brutal-black bg-white p-5 shadow-brutal-lg"
    >
      <div className="mb-6 flex items-center justify-between">
        <span className="rounded-xl border-[3px] border-brutal-black bg-brutal-yellow px-4 py-2 text-lg font-black text-brutal-black shadow-brutal-sm">
          SOAL NO. {number}
        </span>
        <span className="rounded-lg border-2 border-brutal-black bg-slate-200 px-3 py-1.5 text-sm font-black text-brutal-black">
          {question.expWeight ?? CBT_LIMIT.DEFAULT_EXP_WEIGHT} EXP
        </span>
      </div>

      <div className="mb-8">
        {question.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={question.imageUrl}
            alt={`Gambar soal nomor ${number}`}
            loading="lazy"
            decoding="async"
            className="mb-5 max-w-full rounded-xl border-[3px] border-brutal-black object-contain"
          />
        ) : null}
        <RichContent id={textId} html={question.questionText} className="text-lg font-bold leading-relaxed text-brutal-black" />
      </div>

      {renderAnswerArea()}

      {review !== undefined && review.isCorrect !== null ? (
        <p
          className={`mb-6 rounded-xl border-[3px] border-brutal-black p-3 text-center text-sm font-black uppercase ${
            review.isCorrect ? "bg-green-200 text-green-900" : "bg-red-200 text-red-900"
          }`}
        >
          {review.isCorrect ? "Jawabanmu benar" : "Jawabanmu salah"}
        </p>
      ) : null}

      {review?.explanation ? (
        <div className="mb-8 rounded-xl border-[3px] border-brutal-blue bg-blue-50 p-4">
          <h3 className="m-0 mb-2 flex items-center gap-2 text-sm font-black uppercase text-brutal-blue">
            <Lightbulb size={16} aria-hidden="true" /> Pembahasan
          </h3>
          <RichContent html={review.explanation} className="text-sm font-bold leading-relaxed text-brutal-black" />
        </div>
      ) : null}

      <div className="flex gap-3 border-t-4 border-slate-200 pt-6">
        <button type="button" onClick={onPrevious} disabled={number === 1} className={`${NAV_BUTTON_CLASS} flex-1 bg-slate-200 text-brutal-black`}>
          <ChevronLeft size={18} aria-hidden="true" /> Kembali
        </button>
        {isLast && !isReadOnly && onFinish !== undefined ? (
          <button type="button" onClick={onFinish} className={`${NAV_BUTTON_CLASS} flex-[2] bg-green-500 text-white hover:bg-green-600`}>
            <CheckCheck size={18} aria-hidden="true" /> Selesai
          </button>
        ) : (
          <button
            type="button"
            onClick={onNext}
            disabled={isLast}
            className={`${NAV_BUTTON_CLASS} flex-[2] bg-brutal-blue text-white hover:bg-blue-700`}
          >
            Lanjut <ChevronRight size={18} aria-hidden="true" />
          </button>
        )}
      </div>
    </section>
  );
});

export default CbtQuestionPaper;