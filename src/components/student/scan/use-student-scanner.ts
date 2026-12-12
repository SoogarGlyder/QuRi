"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { useTransientMessage } from "@/components/student/scan/use-transient-message";
import {
  getAvailableTeachersDropdown,
  scanAttendance,
  type TeacherDropdownItem,
} from "@/features/attendance/actions/student-scan.action";
import { SCAN_MODE, SESSION_TYPE, type ScanMode } from "@/features/attendance/constants/attendance.const";
import { SCAN_UI_MESSAGE } from "@/features/attendance/constants/scan-ui-message.const";
import { findOngoingSession, readCompanionTeacherId } from "@/features/attendance/utils/active-session.util";
import { describeScanVisual } from "@/features/attendance/utils/describe-scan-outcome.util";
import { appendLocationHint, readLocation } from "@/features/attendance/utils/geolocation.util";
import { detectScanKind } from "@/features/attendance/utils/scan-kind.util";
import { validateScanRequest } from "@/features/attendance/utils/scan-request.util";
import type { StudySessionEntry } from "@/features/dashboard";

const MESSAGE_VISIBLE_MS = 3_000;

type ScanStatus = "idle" | "locating" | "sending";
export type ScanPhase = "scanning" | "busy" | "result";

interface ScanResult {
  readonly message: string;
  readonly isError: boolean;
  readonly status: string | null;
}

interface UseStudentScannerOptions {
  readonly history: readonly StudySessionEntry[];
  readonly isScanTabActive: boolean;
}

export function useStudentScanner({ history, isScanTabActive }: UseStudentScannerOptions) {
  const router = useRouter();
  const feedback = useTransientMessage(MESSAGE_VISIBLE_MS);
  const busyRef = useRef(false);

  const ongoingConsultation = findOngoingSession(history, SESSION_TYPE.CONSULTATION);
  const hasActiveConsultation = ongoingConsultation !== undefined;
  const hasActiveClass = findOngoingSession(history, SESSION_TYPE.CLASS) !== undefined;

  // Sesi yang sedang berjalan menentukan mode. Pilihan manual hanya berlaku saat tidak ada sesi.
  const [modeOverride, setModeOverride] = useState<ScanMode | null>(null);
  const mode: ScanMode = hasActiveConsultation
    ? SCAN_MODE.CONSULTATION
    : hasActiveClass
      ? SCAN_MODE.CLASS
      : (modeOverride ?? SCAN_MODE.CLASS);

  const [status, setStatus] = useState<ScanStatus>("idle");
  const [result, setResult] = useState<ScanResult | null>(null);
  const [subject, setSubject] = useState(() => ongoingConsultation?.subjectName ?? "");
  const [teacher, setTeacher] = useState(() => readCompanionTeacherId(ongoingConsultation?.companionTeacherId));
  const [teachers, setTeachers] = useState<readonly TeacherDropdownItem[]>([]);
  const [hasLoadedTeachers, setHasLoadedTeachers] = useState(false);

  // Daftar guru dimuat hanya saat dibutuhkan: tab pindai terbuka dan akan memulai konsultasi baru.
  const needsTeachers =
    isScanTabActive && mode === SCAN_MODE.CONSULTATION && !hasActiveConsultation && !hasLoadedTeachers;

  useEffect(() => {
    if (!needsTeachers) return;

    let isCancelled = false;
    void getAvailableTeachersDropdown().then((response) => {
      if (isCancelled) return;

      if (response.ok && response.data) {
        setTeachers(response.data);
        setHasLoadedTeachers(true);
      } else {
        feedback.show(SCAN_UI_MESSAGE.TEACHERS_FAILED, true);
      }
    });

    return () => {
      isCancelled = true;
    };
    // `feedback.show` sengaja tidak jadi dependensi: pemuatan hanya ditentukan oleh needsTeachers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsTeachers]);

  const reset = (): void => {
    setResult(null);
    feedback.clear();
  };

  const handleBarcode = async (text: string): Promise<void> => {
    // Pengunci SINKRON: pemindai memanggil berulang untuk kode yang sama, dan server memperlakukan
    // pindai kedua sebagai check-out. State React baru berubah di render berikutnya, terlalu lambat.
    if (busyRef.current || result !== null) return;
    busyRef.current = true;

    try {
      const validationError = validateScanRequest({
        mode,
        kind: detectScanKind(text),
        hasActiveConsultation,
        subject,
        teacher,
      });
      if (validationError !== null) {
        feedback.show(validationError, true);
        return;
      }

      feedback.clear();
      setStatus("locating");
      const location = await readLocation();

      setStatus("sending");
      try {
        const response = await scanAttendance({
          qrText: text,
          ...(mode === SCAN_MODE.CONSULTATION && { selectedSubject: subject, selectedTeacher: teacher }),
          ...(location.status === "ok" && { location: location.reading }),
        });

        if (response.ok) {
          setResult({ message: response.message, isError: false, status: response.data?.status ?? null });
          setModeOverride(null);
          router.refresh();
        } else {
          setResult({ message: appendLocationHint(response.message, location), isError: true, status: null });
        }
      } catch {
        setResult({ message: SCAN_UI_MESSAGE.NETWORK_ERROR, isError: true, status: null });
      }
    } finally {
      busyRef.current = false;
      setStatus("idle");
    }
  };

  const phase: ScanPhase = status !== "idle" ? "busy" : result !== null ? "result" : "scanning";
  const message =
    status === "locating"
      ? SCAN_UI_MESSAGE.LOCATING
      : status === "sending"
        ? SCAN_UI_MESSAGE.SENDING
        : (result?.message ?? feedback.message);

  return {
    mode,
    setMode: (next: ScanMode): void => {
      setModeOverride(next);
      reset();
    },
    phase,
    message,
    isError: result?.isError ?? feedback.isError,
    visual: result === null ? null : describeScanVisual({ isError: result.isError, status: result.status }),
    selectedSubject: subject,
    setSelectedSubject: setSubject,
    selectedTeacher: teacher,
    setSelectedTeacher: setTeacher,
    teachers,
    hasActiveConsultation,
    hasActiveClass,
    onBarcodeRead: handleBarcode,
    onCameraError: (text: string): void => feedback.show(text, true),
    reset,
  };
}

export type StudentScanner = ReturnType<typeof useStudentScanner>;