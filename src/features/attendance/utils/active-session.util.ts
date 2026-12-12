// attendance/utils/active-session.util.ts
import { SESSION_STATUS, type SessionType } from "@/features/attendance/constants/attendance.const";

export function findOngoingSession<T extends { readonly sessionType: string; readonly status: string }>(
  history: readonly T[],
  sessionType: SessionType,
): T | undefined {
  return history.find((entry) => entry.sessionType === sessionType && entry.status === SESSION_STATUS.ONGOING.id);
}

/** Pendamping bisa berupa id, objek ringkas, atau kosong. */
export function readCompanionTeacherId(
  companion: string | { readonly _id?: string | undefined } | null | undefined,
): string {
  if (typeof companion === "string") return companion;

  return companion?._id ?? "";
}