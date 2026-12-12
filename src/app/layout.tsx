import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import type { Metadata, Viewport } from "next";
import { Encode_Sans, League_Spartan } from "next/font/google";

import InstallPrompt from "@/components/InstallPrompt";
import UpdatePrompt from "@/components/UpdatePrompt";
import { SITE_URL } from "@/core/config/site";
import { BRAND } from "@/shared/constants/brand.const";
import "./globals.css";

// Font variabel: satu berkas per font, semua bobot tersedia.
const encodeSans = Encode_Sans({ variable: "--font-encode-sans", subsets: ["latin"], display: "swap" });
const leagueSpartan = League_Spartan({ variable: "--font-spartan", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: `${BRAND.NAME} | Portal Belajar`, template: `%s | ${BRAND.NAME}` },
  description:
    "QuRi: Sistem Manajemen Pembelajaran (LMS) Terpadu untuk Siswa dan Pengajar Bimbingan Belajar Quantum Research.",
  authors: [{ name: "Quantum Research IT Team" }],
  creator: "Bimbingan Belajar Quantum Research",
  publisher: "Quantum Research",
  // Portal berisi data siswa di balik login: tidak perlu diindeks mesin pencari.
  robots: { index: false, follow: false },
  openGraph: {
    title: "QuRi - Portal Akademik",
    description: "Pantau progres belajar, statistik harian, dan absensi dalam satu genggaman digital bersama QuRi.",
    url: SITE_URL,
    siteName: BRAND.NAME,
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "QuRi by Quantum Research" }],
    locale: BRAND.LOCALE,
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "QuRi Portal",
    description: "QuRi: Sistem LMS Modern Terintegrasi.",
    images: ["/og-image.png"],
  },
  icons: { icon: "/logo-qr.png", apple: "/logo-qr.png" },
  appleWebApp: { capable: true, title: BRAND.NAME, statusBarStyle: "black-translucent" },
};

// Pembesaran layar TIDAK dimatikan (maximumScale dihapus): syarat aksesibilitas bagi siswa dengan penglihatan rendah.
export const viewport: Viewport = {
  themeColor: BRAND.COLOR_THEME,
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "light",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // Hanya <html> yang menekan peringatan hidrasi (ekstensi browser mengubah atribut class-nya).
    <html lang={BRAND.LANG} className={`${encodeSans.variable} ${leagueSpartan.variable}`} suppressHydrationWarning>
      <body className="antialiased">
        <UpdatePrompt />
        <InstallPrompt />
        {children}
        <SpeedInsights />
        <Analytics />
      </body>
    </html>
  );
}