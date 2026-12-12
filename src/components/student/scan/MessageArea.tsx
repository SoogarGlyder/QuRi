"use client";

import { memo } from "react";

import type { ScanPhase } from "@/components/student/scan/use-student-scanner";

interface MessageAreaProps {
  readonly phase: ScanPhase;
  readonly message: string;
  readonly isError: boolean;
  readonly onReset: () => void;
}

const MessageArea = memo(function MessageArea({ phase, message, isError, onReset }: MessageAreaProps) {
  const base = "rounded-2xl border-[3px] border-brutal-black p-5 text-center shadow-brutal";

  return (
    <div className="mx-4 mt-6 min-h-[80px]">
      {phase === "busy" ? (
        <p
          role="status"
          className={`${base} m-0 bg-yellow-100 font-black uppercase text-brutal-black motion-safe:animate-pulse`}
        >
          {message}
        </p>
      ) : null}

      {phase === "result" && message !== "" ? (
        <div role={isError ? "alert" : "status"} className={`${base} ${isError ? "bg-brutal-red text-white" : "bg-green-400 text-brutal-black"}`}>
          <p className="m-0 mb-4 text-base font-black leading-snug">{message}</p>
          <button type="button" onClick={onReset} className="brutal-btn w-full border-[3px] bg-white py-3.5 text-sm text-brutal-black shadow-brutal active:translate-x-1 active:translate-y-1">
            Scan Ulang
          </button>
        </div>
      ) : null}

      {phase === "scanning" && message !== "" ? (
        <p role={isError ? "alert" : "status"} className={`${base} m-0 font-black ${isError ? "bg-red-100 text-brutal-red" : "bg-blue-100 text-brutal-black"}`}>
          {message}
        </p>
      ) : null}
    </div>
  );
});

export default MessageArea;