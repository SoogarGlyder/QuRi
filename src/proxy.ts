import { NextResponse, type NextRequest } from "next/server";

import { AUTH_CONFIG } from "@/core/config/auth.const";
import { createLogger } from "@/core/observability/logger";
import { resolveEffectiveRole } from "@/features/auth/services/effective-role.service";
import {
  decideRouteAccess,
  isPublicPath,
} from "@/features/auth/services/route-access.service";
import { verifySessionToken } from "@/features/auth/services/session-verifier.service";

const logger = createLogger("proxy");

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;

  // Rute publik tidak perlu verifikasi token.
  if (isPublicPath(pathname)) return NextResponse.next();

  const verification = await verifySessionToken(
    request.cookies.get(AUTH_CONFIG.COOKIE_NAME)?.value,
  );
  const session = verification.status === "valid" ? verification.session : null;
  const role = session ? resolveEffectiveRole(session) : null;

  const decision = decideRouteAccess({ pathname, role });
  if (decision.type === "allow") return NextResponse.next();

  if (verification.status === "invalid") {
    logger.warn("Rejected request with an invalid session token.", { pathname });
  }
  if (session && decision.reason === "forbidden") {
    logger.warn("Blocked access to a forbidden route.", {
      pathname,
      userId: session.userId,
      role,
    });
  }

  const response = NextResponse.redirect(new URL(decision.to, request.url));

  if (verification.status === "expired" || verification.status === "invalid") {
    response.cookies.delete(AUTH_CONFIG.COOKIE_NAME);
  }

  return response;
}

// Matcher harus berupa literal statis (syarat Next.js).
// "/api/*" dikecualikan: setiap route handler WAJIB melakukan autentikasi dan otorisasi sendiri.
export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|manifest.webmanifest|robots.txt|sitemap.xml|sw.js|icons/|.*\\.(?:png|jpg|jpeg|svg|webp|ico|css|js|map|woff2?)$).*)",
  ],
};