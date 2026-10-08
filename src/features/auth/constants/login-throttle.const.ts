export const LOGIN_THROTTLE = {
  WINDOW_MS: 15 * 60 * 1000,
  MAX_ATTEMPTS_PER_IDENTIFIER: 5,
  /** Hanya kegagalan yang dihitung per IP, supaya siswa sekolah satu jaringan tidak saling mengunci. */
  MAX_FAILURES_PER_IP: 50,
} as const;