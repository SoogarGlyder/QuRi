// components/student/scan/use-transient-message.ts
"use client";

import { useEffect, useState } from "react";

interface Feedback {
  readonly message: string;
  readonly isError: boolean;
  readonly isPersistent: boolean;
}

const EMPTY_FEEDBACK: Feedback = { message: "", isError: false, isPersistent: false };

/** Pesan yang hilang sendiri. Penghitung waktu dibersihkan otomatis saat pesan berganti atau komponen dilepas. */
export function useTransientMessage(durationMs: number) {
  const [feedback, setFeedback] = useState<Feedback>(EMPTY_FEEDBACK);

  useEffect(() => {
    if (feedback.message === "" || feedback.isPersistent) return;

    const timer = setTimeout(() => setFeedback(EMPTY_FEEDBACK), durationMs);

    return () => clearTimeout(timer);
  }, [feedback, durationMs]);

  return {
    message: feedback.message,
    isError: feedback.isError,
    show: (message: string, isError: boolean, options?: { readonly persist?: boolean }): void =>
      setFeedback({ message, isError, isPersistent: options?.persist === true }),
    clear: (): void => setFeedback(EMPTY_FEEDBACK),
  };
}