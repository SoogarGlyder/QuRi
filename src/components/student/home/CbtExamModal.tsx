"use client";

import { BookOpen, CirclePlay, Clock, ListOrdered, TriangleAlert, X } from "lucide-react";
import { memo, useId } from "react";

import Dialog from "@/components/ui/Dialog";
import { EXAM_UI } from "@/features/cbt/constants/exam-ui.const";

export interface ExamDataDTO {
  readonly id: string;
  readonly title: string;
  readonly subjectName: string;
  readonly durationMinutes: number;
  readonly questionCount: number;
  readonly additionalRules?: readonly string[];
}

interface CbtExamModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly onStart: () => void;
  readonly examData: ExamDataDTO | null;
  /** `true` selama soal diambil dari server (waktu mulai berjalan setelah ini berhasil). */
  readonly isStarting?: boolean;
  readonly startError?: string | null;
}

interface InfoRowProps {
  readonly icon: React.ReactNode;
  readonly label: string;
  readonly value: string;
}

function InfoRow({ icon, label, value }: InfoRowProps) {
  return (
    <div className="flex items-center gap-3">
      <span className="text-brutal-blue">{icon}</span>
      <div>
        <span className="block text-[10px] font-black uppercase tracking-widest text-slate-500">{label}</span>
        <p className="m-0 text-sm font-bold text-brutal-black">{value}</p>
      </div>
    </div>
  );
}

const CbtExamModal = memo(function CbtExamModal({ isOpen, onClose, onStart, examData, isStarting = false, startError = null }: CbtExamModalProps) {
  const titleId = useId();
  if (!examData) return null;

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      labelledBy={titleId}
      panelClassName="relative w-full max-w-[400px] animate-slide-up rounded-2xl border-4 border-brutal-black bg-brutal-light p-6 shadow-brutal-yellow outline-none"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Tutup konfirmasi ujian"
        className="absolute -right-3 -top-3 flex size-9 items-center justify-center rounded-full border-[3px] border-brutal-black bg-brutal-red text-white shadow-brutal-sm active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
      >
        <X size={16} aria-hidden="true" />
      </button>

      <h2 id={titleId} className="mb-5 text-center text-xl font-black uppercase text-brutal-black">Konfirmasi Ujian</h2>

      <div className="mb-6 flex flex-col gap-3 rounded-xl border-[3px] border-brutal-black bg-slate-100 p-4 shadow-brutal-sm">
        <InfoRow icon={<BookOpen size={20} aria-hidden="true" />} label="Mata Pelajaran" value={`${examData.subjectName} - ${examData.title}`} />
        <InfoRow icon={<ListOrdered size={20} aria-hidden="true" />} label="Jumlah Soal" value={`${examData.questionCount} Soal`} />
        <InfoRow icon={<Clock size={20} aria-hidden="true" />} label="Durasi" value={`${examData.durationMinutes} Menit`} />
      </div>

      <div className="rounded-xl border-[3px] border-brutal-black bg-yellow-100 p-4 shadow-brutal-sm">
        <h3 className="m-0 mb-2 flex items-center gap-2 text-sm font-black uppercase text-brutal-black">
          <TriangleAlert className="text-brutal-red" size={16} aria-hidden="true" /> Peraturan
        </h3>
        <ul className="m-0 list-disc space-y-1 pl-5 text-xs font-bold text-slate-700">
          <li>Waktu mulai dihitung setelah tombol ditekan dan terus berjalan walau internet terputus.</li>
          <li>Pastikan koneksi internet stabil saat mengumpulkan jawaban.</li>
          <li>Jangan berpindah tab atau aplikasi. Pelanggaran ke-{EXAM_UI.MAX_VIOLATIONS} mengumpulkan jawabanmu otomatis.</li>
          {examData.additionalRules?.map((rule) => <li key={rule}>{rule}</li>)}
        </ul>
      </div>

      {startError !== null ? (
        <p role="alert" className="mt-4 rounded-xl border-[3px] border-brutal-black bg-red-100 p-3 text-center text-xs font-black text-brutal-red">
          {startError}
        </p>
      ) : null}

      <div className="mt-6 flex gap-3">
        <button type="button" onClick={onClose} className="brutal-btn flex-1 border-[3px] bg-slate-200 py-3 text-sm text-brutal-black shadow-brutal-sm hover:bg-slate-300">
          BATAL
        </button>
        <button
          type="button"
          onClick={onStart}
          disabled={isStarting}
          className="brutal-btn flex flex-[2] items-center justify-center gap-2 border-[3px] bg-brutal-blue py-3 text-sm text-white shadow-brutal-sm hover:bg-blue-700"
        >
          {isStarting ? "Menyiapkan..." : <>Mulai Ujian <CirclePlay size={16} aria-hidden="true" /></>}
        </button>
      </div>
    </Dialog>
  );
});

export default CbtExamModal;