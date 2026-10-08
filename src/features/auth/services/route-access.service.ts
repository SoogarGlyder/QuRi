import { AUTH_CONFIG } from "@/core/config/auth.const";
import {
  HOME_PATH_BY_ROLE,
  PUBLIC_PATH_PREFIXES,
  ROUTE_ACCESS_RULES,
  type EffectiveRole,
  type RouteAccessRule,
} from "@/features/auth/constants/access-policy.const";

export type RouteAccessDecision =
  | { readonly type: "allow" }
  | {
      readonly type: "redirect";
      readonly to: string;
      readonly reason: "unauthenticated" | "forbidden";
    };

interface RouteAccessInput {
  readonly pathname: string;
  readonly role: EffectiveRole | null;
}

const ALLOW: RouteAccessDecision = { type: "allow" };

const RULES_BY_SPECIFICITY: readonly RouteAccessRule[] = [
  ...ROUTE_ACCESS_RULES,
].sort((a, b) => b.pathPrefix.length - a.pathPrefix.length);

/** Cocok per batas segmen: "/admin" cocok dengan "/admin/x", bukan "/administrasi". */
function matchesPathPrefix(pathname: string, prefix: string): boolean {
  if (prefix === "/") return true;
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATH_PREFIXES.some((prefix) => matchesPathPrefix(pathname, prefix));
}

export function decideRouteAccess({
  pathname,
  role,
}: RouteAccessInput): RouteAccessDecision {
  if (isPublicPath(pathname)) return ALLOW;

  if (role === null) {
    return { type: "redirect", to: AUTH_CONFIG.LOGIN_PATH, reason: "unauthenticated" };
  }

  const matchedRule = RULES_BY_SPECIFICITY.find((rule) =>
    matchesPathPrefix(pathname, rule.pathPrefix),
  );

  if (matchedRule?.allowedRoles.includes(role)) return ALLOW;

  return { type: "redirect", to: HOME_PATH_BY_ROLE[role], reason: "forbidden" };
}