import "server-only";
import { errors as joseErrors, jwtVerify } from "jose";

import { AUTH_CONFIG } from "@/core/config/auth.const";
import {
  sessionPayloadSchema,
  type SessionPayload,
} from "@/features/auth/schemas/session.schema";
import { getJwtSecret } from "@/features/auth/services/jwt-secret.service";

export type SessionVerification =
  | { readonly status: "valid"; readonly session: SessionPayload }
  | { readonly status: "missing" }
  | { readonly status: "expired" }
  | { readonly status: "invalid" };

export async function verifySessionToken(
  token: string | undefined,
): Promise<SessionVerification> {
  if (!token) return { status: "missing" };

  // Sengaja di luar try/catch: error konfigurasi harus gagal keras (500),
  // bukan diam-diam dianggap "token tidak valid" dan mengeluarkan semua pengguna.
  const secret = getJwtSecret();

  try {
    const { payload } = await jwtVerify(token, secret, {
      algorithms: [AUTH_CONFIG.JWT_ALGORITHM],
    });
    const parsedSession = sessionPayloadSchema.safeParse(payload);

    return parsedSession.success
      ? { status: "valid", session: parsedSession.data }
      : { status: "invalid" };
  } catch (error) {
    if (error instanceof joseErrors.JWTExpired) return { status: "expired" };
    return { status: "invalid" };
  }
}