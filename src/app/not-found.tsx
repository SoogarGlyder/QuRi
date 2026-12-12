// app/not-found.tsx
import Link from "next/link";

import { ROUTE } from "@/core/config/routes.const";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-brutal-bg-main p-4">
      <div className="brutal-panel max-w-md bg-brutal-light p-6 text-center shadow-brutal-lg">
        <h1 className="mb-2 text-2xl font-black uppercase text-brutal-black">Halaman Tidak Ditemukan</h1>
        <Link href={ROUTE.HOME} className="brutal-btn mt-4 inline-block bg-brutal-blue px-6 py-3 text-white">
          Kembali ke Beranda
        </Link>
      </div>
    </main>
  );
}