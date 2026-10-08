import "server-only";
import { randomInt } from "node:crypto";

import { PARTICIPANT_ID } from "@/features/users/constants/participant-id.const";

export type ParticipantIdKind = "STUDENT" | "TEACHER" | "ADMIN";

const SUFFIX_MIN = 10 ** (PARTICIPANT_ID.SUFFIX_DIGITS - 1);
const SUFFIX_MAX_EXCLUSIVE = 10 ** PARTICIPANT_ID.SUFFIX_DIGITS;

const FORMAT_BY_KIND: Readonly<
  Record<ParticipantIdKind, (branchCode: string, suffix: number) => string>
> = {
  STUDENT: (branchCode, suffix) => `QR-${branchCode}-${suffix}`,
  TEACHER: (branchCode, suffix) => `QR-${branchCode}-GURU-${suffix}`,
  ADMIN: (branchCode, suffix) => `${branchCode}_ADMIN_${suffix}`,
};

/** Bentrok ditangani pemanggil lewat unique index (coba ulang saat E11000 pada participantId). */
export function generateParticipantId(
  kind: ParticipantIdKind,
  branchCode: string,
): string {
  return FORMAT_BY_KIND[kind](branchCode, randomInt(SUFFIX_MIN, SUFFIX_MAX_EXCLUSIVE));
}