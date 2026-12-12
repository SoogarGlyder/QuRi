"use client";

import { BookOpen, Lightbulb } from "lucide-react";
import { memo, useId } from "react";

import type { TeacherDropdownItem } from "@/features/attendance/actions/student-scan.action";
import { INDEPENDENT_COMPANION, SCAN_MODE, type ScanMode } from "@/features/attendance/constants/attendance.const";
import { CONSULTATION_SUBJECT_OPTIONS } from "@/features/learning/constants/academic.const";

interface ModeSelectorProps {
  readonly mode: ScanMode;
  readonly onModeChange: (mode: ScanMode) => void;
  readonly hasActiveClass: boolean;
  readonly hasActiveConsultation: boolean;
  readonly selectedSubject: string;
  readonly onSubjectChange: (subject: string) => void;
  readonly selectedTeacher: string;
  readonly onTeacherChange: (teacher: string) => void;
  readonly teachers: readonly TeacherDropdownItem[];
}

const MODES = [
  { value: SCAN_MODE.CLASS, label: "Kelas", Icon: BookOpen },
  { value: SCAN_MODE.CONSULTATION, label: "Konsul", Icon: Lightbulb },
] as const;

const SELECT_CLASS =
  "w-full cursor-pointer rounded-xl border-[3px] border-brutal-black bg-blue-100 p-3.5 text-base font-black uppercase tracking-wide text-brutal-black shadow-brutal-sm outline-none transition-all focus:bg-blue-200";

const ModeSelector = memo(function ModeSelector({
  mode, onModeChange, hasActiveClass, hasActiveConsultation,
  selectedSubject, onSubjectChange, selectedTeacher, onTeacherChange, teachers,
}: ModeSelectorProps) {
  const uid = useId();
  const isLocked = hasActiveClass || hasActiveConsultation;
  const needsConsultationDetails = mode === SCAN_MODE.CONSULTATION && !isLocked;

  return (
    <div className="mx-4 mb-6 rounded-2xl border-[3px] border-brutal-black bg-slate-200 p-2 shadow-brutal">
      <fieldset className="m-0 border-none p-0">
        <legend className="sr-only">Mode pemindaian</legend>
        <div className="flex gap-2">
          {MODES.map(({ value, label, Icon }) => (
            <label
              key={value}
              className={`flex flex-1 items-center justify-center gap-2 rounded-xl border-[3px] py-3 text-sm font-black uppercase transition-all duration-100 focus-within:outline-4 focus-within:outline-offset-2 focus-within:outline-brutal-blue ${
                mode === value
                  ? "border-brutal-black bg-white text-brutal-black shadow-brutal-sm"
                  : "cursor-pointer border-transparent bg-transparent text-slate-500 hover:bg-slate-300"
              } ${isLocked && mode !== value ? "opacity-40" : ""}`}
            >
              <input
                type="radio"
                name={`${uid}-mode`}
                checked={mode === value}
                disabled={isLocked}
                onChange={() => onModeChange(value)}
                className="sr-only"
              />
              <Icon size={18} aria-hidden="true" /> {label}
            </label>
          ))}
        </div>
      </fieldset>

      {isLocked ? (
        <p role="status" className="mt-3 rounded-xl border-[3px] border-brutal-red bg-red-200 p-4 text-center font-black uppercase text-brutal-red shadow-brutal">
          {hasActiveClass ? "Scan untuk selesai kelas" : "Scan untuk selesai konsul"}
        </p>
      ) : null}

      {needsConsultationDetails ? (
        <div className="relative z-10 mt-3 flex flex-col gap-2 rounded-xl border-[3px] border-brutal-black bg-white p-4 shadow-brutal">
          <label htmlFor={`${uid}-subject`} className="sr-only">Mata pelajaran konsul</label>
          <select id={`${uid}-subject`} value={selectedSubject} onChange={(event) => onSubjectChange(event.target.value)} className={SELECT_CLASS}>
            <option value="">-- Pilih Mapel --</option>
            {CONSULTATION_SUBJECT_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>

          <label htmlFor={`${uid}-teacher`} className="sr-only">Pendamping konsul</label>
          <select id={`${uid}-teacher`} value={selectedTeacher} onChange={(event) => onTeacherChange(event.target.value)} className={SELECT_CLASS}>
            <option value="">-- Pilih Pendamping --</option>
            <option value={INDEPENDENT_COMPANION}>Belajar Mandiri (Tanpa Pengajar)</option>
            {teachers.map((teacher) => <option key={teacher._id} value={teacher._id}>{teacher.name}</option>)}
          </select>
        </div>
      ) : null}
    </div>
  );
});

export default ModeSelector;