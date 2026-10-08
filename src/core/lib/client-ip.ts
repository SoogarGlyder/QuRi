import "server-only";
import { headers } from "next/headers";

/**
 * Di Vercel, header ini diisi platform dan nilai kiriman klien ditimpa.
 * Di luar Vercel, pastikan reverse proxy Anda juga menimpanya; kalau tidak, nilainya bisa dipalsukan.
 */
export async function getClientIp(): Promise<string | null> {
  const requestHeaders = await headers();
  const realIp = requestHeaders.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  const forwardedIp = requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwardedIp ? forwardedIp : null;
}