// components/student/scan/use-student-scanner.ts
"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { useTransientMessage } from "@/components/student/scan/use-transient-message";
import {
  getAvailableTeachersDropdown,
  scanAttendance,
  type TeacherDropdownItem,
} from "@/features/attendance/actions/student-scan.action";
import { SCAN_MODE, SESSION_TYPE, type ScanMode } from "@/features/attendance/constants/attendance.const";
import { SCAN_UI_MESSAGE } from "@/features/attendance/constants/scan-ui-message.const";
import { findOngoingSession, readCompanionTeacherId } from "@/features/attendance/utils/active-session.util";
import { appendLocationHint, readLocation } from "@/features/attendance/utils/geolocation.util";
import { detectScanKind } from "@/features/attendance/utils/scan-kind.util";
import { validateScanRequest } from "@/features/attendance/utils/scan-request.util";
import type { StudySessionEntry } from "@/features/dashboard";

const MESSAGE_VISIBLE_MS = 3_000;

type ScanStatus = "idle" | "locating" | "sending";

interface UseStudentScannerOptions {
  readonly history: readonly StudySessionEntry[];
  readonly isScanTabActive: boolean;
}

export function useStudentScanner({ history, isScanTabActive }: UseStudentScannerOptions) {
  const router = useRouter();
  const feedback = useTransientMessage(MESSAGE_VISIBLE_MS);

  const ongoingConsultation = findOngoingSession(history, SESSION_TYPE.CONSULTATION);
  const hasActiveConsultation = ongoingConsultation !== undefined;
  const hasActiveClass = findOngoingSession(history, SESSION_TYPE.CLASS) !== undefined;

  // Mode bawaan diturunkan dari data. Pilihan manual siswa menimpanya sampai satu pindaian berhasil.
  const [modeOverride, setModeOverride] = useState<ScanMode | null>(null);
  const mode: ScanMode = modeOverride ?? (hasActiveConsultation ? SCAN_MODE.CONSULTATION : SCAN_MODE.CLASS);

  const [status, setStatus] = useState<ScanStatus>("idle");
  const [scannedText, setScannedText] = useState("");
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
    // `feedback.show` sengaja tidak jadi dependensi: yang menentukan pemuatan hanya needsTeachers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsTeachers]);

  const handleBarcode = async (text: string): Promise<void> => {
    if (status !== "idle") return;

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

    setScannedText(text);
    setStatus("locating");
    feedback.show(SCAN_UI_MESSAGE.LOCATING, false, { persist: true });
    const location = await readLocation();

    setStatus("sending");
    feedback.show(SCAN_UI_MESSAGE.SENDING, false, { persist: true });

    try {
      const response = await scanAttendance({
        qrText: text,
        ...(mode === SCAN_MODE.CONSULTATION && { selectedSubject: subject, selectedTeacher: teacher }),
        ...(location.status === "ok" && { location: location.reading }),
      });

      if (response.ok) {
        feedback.show(response.message, false);
        setModeOverride(null);
        router.refresh();
      } else {
        feedback.show(appendLocationHint(response.message, location), true);
      }
    } catch {
      feedback.show(SCAN_UI_MESSAGE.NETWORK_ERROR, true);
    } finally {
      setStatus("idle");
    }
  };

  return {
    mode,
    setMode: (next: ScanMode): void => setModeOverride(next),
    // Teks yang dipindai hanya tampil selama pesan masih terlihat.
    scanResult: feedback.message === "" ? "" : scannedText,
    systemMessage: feedback.message,
    isError: feedback.isError,
    isLoading: status !== "idle",
    selectedSubject: subject,
    setSelectedSubject: setSubject,
    selectedTeacher: teacher,
    setSelectedTeacher: setTeacher,
    teachers,
    hasActiveConsultation,
    hasActiveClass,
    onBarcodeRead: handleBarcode,
    onCameraError: (text: string): void => feedback.show(text, true),
    reset: feedback.clear,
  };
}