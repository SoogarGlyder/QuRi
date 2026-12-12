"use client";

import { CircleCheck, CircleX, TriangleAlert, WifiOff } from "lucide-react";
import { useId } from "react";

import CbtQuestionPaper from "@/components/student/home/CbtQuestionPaper";
import { useCbtExam, type ExamPhase } from "@/components/student/home/use-cbt-exam";
import Dialog from "@/components/ui/Dialog";
import type { QuizQuestionsDTO } from "@/features/cbt/actions/quiz-execution.action";
import { EXAM_MESSAGE, EXAM_UI } from "@/features/cbt/constants/exam-ui.const";
import type { UserLoginDTO } from "@/features/dashboard";
import { describeTimeWarning, formatClock } from "@/features/cbt/utils/exam-timer.util";

interface ActiveExamSessionProps {
  readonly quiz: Pick<QuizQuestionsDTO, "_id" | "title" | "questions" | "remainingSeconds" | "startedAt">;
  readonly student: Pick<UserLoginDTO, "_id" | "name">;
  /** Dipanggil setelah siswa menutup layar hasil. */
  readonly onClose: () => void;
}

const NOOP = (): void => undefined;
const LOW_TIME_SECONDS = 60;
const PRIMARY_BUTTON =
  "brutal-btn w-full border-[3px] py-3 shadow-brutal-sm active:translate-y-0.5 text-white";

function ResultCard({ phase, onClose }: { readonly phase: Extract<ExamPhase, { kind: "done" | "timed_out" }>; readonly onClose: () => void }) {
  const isDone = phase.kind === "done";

  return (
    <div className="flex min-h-dvh items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-2xl border-4 border-brutal-black bg-white p-8 text-center shadow-brutal-yellow">
        {isDone ? (
          <CircleCheck className="mx-auto mb-4 text-green-500" size={56} aria-hidden="true" />
        ) : (
          <CircleX className="mx-auto mb-4 text-brutal-red" size={56} aria-hidden="true" />
        )}
        <h2 className="mb-2 text-xl font-black uppercase text-brutal-black">{isDone ? "Ujian Selesai!" : "Waktu Habis!"}</h2>
        <p className="mb-6 font-bold text-slate-600">
          {isDone
            ? `Skor: ${phase.score} · +${phase.exp} EXP`
            : "Jawabanmu tidak diterima karena waktu pengerjaan sudah berakhir."}
        </p>
        <button type="button" onClick={onClose} className={`${PRIMARY_BUTTON} bg-brutal-blue`}>
          Tutup
        </button>
      </div>
    </div>
  );
}

export default function ActiveExamSession({ quiz, student, onClose }: ActiveExamSessionProps) {
  const titleId = useId();
  const confirmTitleId = useId();
  const warningTitleId = useId();
  const exam = useCbtExam({
    quizId: quiz._id,
    questions: quiz.questions,
    remainingSeconds: quiz.remainingSeconds,
    startedAt: quiz.startedAt,
    userId: student._id,
  });

  const question = quiz.questions[exam.activeIndex];
  const { phase } = exam;
  const isFinished = phase.kind === "done" || phase.kind === "timed_out";
  const isReadOnly = phase.kind !== "running";

  return (
    <Dialog
      isOpen
      onClose={NOOP}
      labelledBy={titleId}
      closeOnEscape={false}
      dismissOnBackdrop={false}
      backdropClassName="fixed inset-0 overflow-y-auto bg-slate-900/95"
      panelClassName="min-h-full outline-none"
    >
      <h2 id={titleId} className="sr-only">{quiz.title}</h2>

      {isFinished ? (
        <ResultCard phase={phase} onClose={onClose} />
      ) : (
        <>
          <header className="sticky top-0 z-10 flex items-center justify-between border-b-4 border-brutal-red bg-brutal-black px-5 py-3 text-white">
            <span className="truncate text-sm font-black uppercase tracking-wide">{student.name}</span>
            <span
              role="timer"
              aria-label="Sisa waktu"
              className={`text-lg font-black tabular-nums ${
                exam.secondsLeft <= LOW_TIME_SECONDS ? "text-brutal-red motion-safe:animate-pulse" : "text-brutal-yellow"
              }`}
            >
              {formatClock(exam.secondsLeft)}
            </span>
          </header>
          <p role="status" className="sr-only">{describeTimeWarning(exam.secondsLeft) ?? ""}</p>

          {exam.notice !== null ? (
            <p role="alert" className="mx-4 mt-4 rounded-xl border-[3px] border-brutal-black bg-yellow-100 p-4 text-center text-sm font-black uppercase text-brutal-black">
              {exam.notice}
            </p>
          ) : null}

          {phase.kind === "submitting" ? (
            <p role="status" className="mx-4 mt-4 rounded-xl border-[3px] border-brutal-black bg-blue-100 p-4 text-center text-sm font-black uppercase text-brutal-black">
              {EXAM_MESSAGE.SUBMITTING}
            </p>
          ) : null}

          {phase.kind === "failed" ? (
            <div role="alert" className="mx-4 mt-4 flex flex-col gap-3 rounded-xl border-[3px] border-brutal-black bg-brutal-red p-4 text-center text-sm font-black text-white">
              <p className="flex items-center justify-center gap-2 uppercase">
                <WifiOff size={18} aria-hidden="true" /> {phase.message}
              </p>
              <button
                type="button"
                onClick={phase.canRetry ? () => void exam.submit() : onClose}
                className="brutal-btn border-[3px] bg-white py-3 text-brutal-black shadow-brutal-sm"
              >
                {phase.canRetry ? "Coba Kirim Lagi" : "Tutup"}
              </button>
            </div>
          ) : null}

          {question !== undefined ? (
            <CbtQuestionPaper
              question={question}
              number={exam.activeIndex + 1}
              total={quiz.questions.length}
              answer={exam.answers[question._id]}
              isReadOnly={isReadOnly}
              onSelect={exam.setAnswer}
              onToggle={exam.toggleAnswer}
              onText={exam.setAnswer}
              onPrevious={exam.goPrevious}
              onNext={exam.goNext}
              onFinish={exam.requestFinish}
            />
          ) : null}

          <Dialog isOpen={exam.isWarningOpen} onClose={exam.dismissWarning} labelledBy={warningTitleId} role="alertdialog" layer="top"
            panelClassName="w-full max-w-sm rounded-2xl border-4 border-brutal-red bg-white p-6 text-center outline-none">
            <TriangleAlert className="mx-auto mb-3 text-brutal-red" size={40} aria-hidden="true" />
            <h3 id={warningTitleId} className="mb-2 font-black uppercase text-brutal-black">
              Peringatan Pelanggaran ({exam.violations}/{EXAM_UI.MAX_VIOLATIONS})
            </h3>
            <p className="mb-5 text-sm font-bold text-slate-600">
              Jangan berpindah tab atau aplikasi selama ujian. Pelanggaran ke-{EXAM_UI.MAX_VIOLATIONS} mengumpulkan jawabanmu otomatis.
            </p>
            <button type="button" onClick={exam.dismissWarning} className={`${PRIMARY_BUTTON} bg-brutal-red`}>
              Saya Mengerti
            </button>
          </Dialog>

          <Dialog isOpen={exam.isConfirmOpen} onClose={exam.cancelFinish} labelledBy={confirmTitleId} role="alertdialog" layer="top"
            panelClassName="w-full max-w-sm rounded-2xl border-4 border-brutal-black bg-white p-6 text-center outline-none">
            <h3 id={confirmTitleId} className="mb-2 font-black uppercase text-brutal-black">Kumpulkan Jawaban?</h3>
            <p className="mb-5 text-sm font-bold text-slate-600">
              {exam.unansweredCount > 0
                ? `Masih ada ${exam.unansweredCount} soal yang belum dijawab. `
                : ""}
              Jawaban tidak bisa diubah lagi setelah dikumpulkan.
            </p>
            <div className="flex gap-3">
              <button type="button" onClick={exam.cancelFinish} className="brutal-btn flex-1 border-[3px] bg-slate-200 py-3 text-brutal-black shadow-brutal-sm">
                Batal
              </button>
              <button type="button" onClick={() => void exam.submit()} className={`${PRIMARY_BUTTON} flex-[2] bg-green-500`}>
                Ya, Kumpulkan
              </button>
            </div>
          </Dialog>
        </>
      )}
    </Dialog>
  );
}