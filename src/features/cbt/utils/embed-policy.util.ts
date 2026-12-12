// cbt/utils/embed-policy.util.ts
import { normalizeMaterialUrl } from "@/features/learning/utils/material-form.util";

/** YouTube dan Google punya origin sendiri, jadi allow-same-origin hanya memberi MEREKA origin mereka. */
export const EMBED_SANDBOX = "allow-scripts allow-same-origin allow-presentation allow-popups";

const YOUTUBE_HOSTS: ReadonlySet<string> = new Set([
  "youtube.com", "www.youtube.com", "m.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com", "youtu.be",
]);
const GOOGLE_EMBED_HOSTS: ReadonlySet<string> = new Set(["drive.google.com", "docs.google.com"]);
const YOUTUBE_ID = /^[\w-]{11}$/;

export type MaterialDisplay =
  | { readonly kind: "embed"; readonly src: string; readonly sandbox: string }
  | { readonly kind: "external"; readonly href: string }
  | { readonly kind: "blocked" };

function parseHttpsUrl(raw: string): URL | null {
  try {
    const url = new URL(raw.trim());

    return url.protocol === "https:" && url.username === "" && url.password === "" ? url : null;
  } catch {
    return null;
  }
}

function extractYoutubeId(url: URL): string | null {
  if (url.hostname === "youtu.be") return url.pathname.split("/")[1] ?? null;
  if (url.pathname === "/watch") return url.searchParams.get("v");
  if (url.pathname.startsWith("/embed/")) return url.pathname.split("/")[2] ?? null;

  return null;
}

/**
 * Hanya host terpercaya yang disematkan; tautan lain dibuka di tab baru, dan tautan yang tidak aman diblokir.
 * PDF juga dibuka di tab baru (penampil pihak ketiga mengirim alamat materi ke server lain dan sering gagal).
 */
export function resolveMaterialDisplay(rawUrl: string): MaterialDisplay {
  const url = parseHttpsUrl(rawUrl);
  if (url === null) return { kind: "blocked" };

  const external: MaterialDisplay = { kind: "external", href: url.toString() };
  if (url.pathname.toLowerCase().endsWith(".pdf")) return external;

  if (YOUTUBE_HOSTS.has(url.hostname)) {
    const id = extractYoutubeId(url);

    return id !== null && YOUTUBE_ID.test(id)
      ? { kind: "embed", src: `https://www.youtube-nocookie.com/embed/${id}`, sandbox: EMBED_SANDBOX }
      : external;
  }

  if (GOOGLE_EMBED_HOSTS.has(url.hostname)) {
    const preview = parseHttpsUrl(normalizeMaterialUrl(url.toString()));

    return preview !== null && preview.pathname.endsWith("/preview")
      ? { kind: "embed", src: preview.toString(), sandbox: EMBED_SANDBOX }
      : external;
  }

  return external;
}