import type { MetadataRoute } from "next";

import { BRAND } from "@/shared/constants/brand.const";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "QuRi | Bimbingan Belajar Quantum Research",
    short_name: BRAND.NAME,
    description: "Portal Pembelajaran Terpadu (LMS) QuRi untuk Siswa dan Pengajar Bimbingan Belajar Quantum Research.",
    start_url: "/",
    scope: "/",
    lang: BRAND.LANG,
    dir: "ltr",
    display: "standalone",
    orientation: "portrait",
    categories: ["education"],
    background_color: BRAND.COLOR_BACKGROUND,
    theme_color: BRAND.COLOR_THEME,
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}