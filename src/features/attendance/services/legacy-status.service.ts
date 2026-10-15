import {
  ATTENDANCE_CONFIG,
  SESSION_STATUS,
  type SessionStatusId,
} from "@/features/attendance/constants/attendance.const";

const VALID_STATUS_IDS: ReadonlySet<string> = new Set(
  Object.values(SESSION_STATUS).map((status) => status.id),
);

function isSessionStatusId(value: string): value is SessionStatusId {
  return VALID_STATUS_IDS.has(value);
}

/**
 * Memecah status lama "sakit (demam)" menjadi { status: "sakit", notes: "demam" }.
 * Mengembalikan null bila bagian status bukan anggota enum (dibiarkan, dilaporkan skrip).
 */
export function splitLegacyStatus(
  rawStatus: string,
): { readonly status: SessionStatusId; readonly notes: string | null } | null {
  const openIndex = rawStatus.indexOf("(");
  const baseStatus = (openIndex === -1 ? rawStatus : rawStatus.slice(0, openIndex))
    .trim()
    .toLowerCase();

  if (!isSessionStatusId(baseStatus)) return null;
  if (openIndex === -1) return { status: baseStatus, notes: null };

  const closeIndex = rawStatus.lastIndexOf(")");
  const rawNotes = closeIndex > openIndex
    ? rawStatus.slice(openIndex + 1, closeIndex)
    : rawStatus.slice(openIndex + 1);
  const notes = rawNotes.trim().slice(0, ATTENDANCE_CONFIG.SESSION_NOTES_MAX_LENGTH);

  return { status: baseStatus, notes: notes === "" ? null : notes };
}