import "server-only";
import { ROUTE } from "@/core/config/routes.const";

const SECONDS_PER_DAY = 24 * 60 * 60;
const SESSION_MAX_AGE_DAYS = 7;

export const AUTH_CONFIG = {
  SALT_ROUNDS: 10,
  LOGIN_PATH: ROUTE.LOGIN,
  SESSION_MAX_AGE_DAYS,
  SESSION_MAX_AGE_SECONDS: SESSION_MAX_AGE_DAYS * SECONDS_PER_DAY,
  COOKIE_NAME: "quantum_ticket",
  JWT_ALGORITHM: "HS256",
  TEMPORARY_PASSWORD_BYTES: 9,
} as const;