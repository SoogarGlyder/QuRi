/**
 * @fileoverview Standardizes API and Server Action responses sent to the frontend.
 */

import { getErrorMessage } from "@/core/errors/error.util";

export const ERROR_CODE = {
  DUPLICATE: "DUPLICATE",
  FORBIDDEN: "FORBIDDEN",
  PAYLOAD_TOO_LARGE: "PAYLOAD_TOO_LARGE",
  RATE_LIMITED: "RATE_LIMITED",
  VALIDATION_FAILED: "VALIDATION_FAILED",
  TIMED_OUT: "TIMED_OUT",
} as const;

export type FieldErrors = Readonly<Record<string, readonly string[]>>;

export interface SuccessResponse<T> {
  readonly ok: true;
  readonly message: string;
  readonly data: T;
  readonly timestamp: string;
}

export interface ErrorResponse {
  readonly ok: false;
  readonly message: string;
  /** Hanya terisi di luar production (debugging). Tidak pernah dikirim ke klien di production. */
  readonly detail: string | null;
  readonly code: string | null;
  readonly fieldErrors?: FieldErrors;
  readonly timestamp: string;
}

export type ApiResponse<T> = SuccessResponse<T> | ErrorResponse;

const IS_PRODUCTION = process.env.NODE_ENV === "production";

function createTimestamp(): string {
  return new Date().toISOString();
}

export const responseUtil = {
  success: <T>(message: string, data: T | null = null): SuccessResponse<T | null> => ({
    ok: true,
    message,
    data,
    timestamp: createTimestamp(),
  }),

  error: (
    message: string,
    errorRaw: unknown = null,
    code: string | null = null,
  ): ErrorResponse => ({
    ok: false,
    message,
    detail:
      !IS_PRODUCTION && errorRaw !== null
        ? getErrorMessage(errorRaw, "Terjadi kesalahan internal")
        : null,
    code,
    timestamp: createTimestamp(),
  }),

  validationError: (message: string, fieldErrors: FieldErrors): ErrorResponse => ({
    ok: false,
    message,
    detail: null,
    code: ERROR_CODE.VALIDATION_FAILED,
    fieldErrors,
    timestamp: createTimestamp(),
  }),
};

/**
 * Serializes data. Useful for stripping MongoDB ObjectIds before sending to Client Components.
 * Note: Consider mapping ObjectIds at the repository level in the future to avoid full tree parsing.
 */
export const serialize = <T>(data: T): T => JSON.parse(JSON.stringify(data));