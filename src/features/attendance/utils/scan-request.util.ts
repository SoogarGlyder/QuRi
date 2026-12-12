// attendance/utils/scan-request.util.ts
import { SCAN_MODE, type ScanMode } from "@/features/attendance/constants/attendance.const";
import { SCAN_UI_MESSAGE } from "@/features/attendance/constants/scan-ui-message.const";
import type { ScanKind } from "@/features/attendance/utils/scan-kind.util";

export interface ScanRequestDraft {
  readonly mode: ScanMode;
  readonly kind: ScanKind;
  readonly hasActiveConsultation: boolean;
  readonly subject: string;
  readonly teacher: string;
}

/** Pesan galat (bahasa pengguna) bila pindaian belum boleh dikirim, atau null bila boleh. */
export function validateScanRequest({
  mode,
  kind,
  hasActiveConsultation,
  subject,
  teacher,
}: ScanRequestDraft): string | null {
  if (mode === SCAN_MODE.CLASS) return kind === "class" ? null : SCAN_UI_MESSAGE.NOT_CLASS_QR;

  if (kind !== "consultation") return SCAN_UI_MESSAGE.NOT_CONSULTATION_QR;
  if (hasActiveConsultation) return null;
  if (subject.trim() === "") return SCAN_UI_MESSAGE.PICK_SUBJECT;

  return teacher.trim() === "" ? SCAN_UI_MESSAGE.PICK_TEACHER : null;
}