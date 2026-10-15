export interface SessionTime {
  readonly start: string;
  readonly end: string;
}

/**
 * Satu-satunya sumber jam sesi. `SESSION_HOUR_OPTIONS` (academic.const) menyimpan teks yang sama
 * dan tersimpan di database, jadi tidak boleh diubah; tes memastikan keduanya selalu sinkron.
 */
export const SESSION_SLOT = {
  WEEKDAY: {
    1: { start: "14:30", end: "16:00" },
    2: { start: "16:00", end: "17:30" },
    3: { start: "17:30", end: "19:00" },
  },
  SATURDAY: {
    1: { start: "10:00", end: "11:30" },
    2: { start: "11:30", end: "13:00" },
    3: { start: "13:00", end: "14:30" },
  },
} as const;

export type SessionNumber = keyof typeof SESSION_SLOT.WEEKDAY;

export function isSessionNumber(value: number): value is SessionNumber {
  return value === 1 || value === 2 || value === 3;
}