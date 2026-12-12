// app/login/page.tsx
import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import Image from "next/image";
import { Suspense } from "react";

import LoginForm from "@/components/login/LoginForm";

export const metadata: Metadata = { title: "Masuk" };

async function CopyrightYear() {
  "use cache";
  cacheLife("days");

  return <>{new Date().getFullYear()}</>;
}

export default function LoginPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-brutal-bg-main p-6 [background-image:radial-gradient(var(--color-brutal-bg-main)_3px,transparent_3px)] [background-size:24px_24px]">
      <div className="flex w-full max-w-[900px] flex-col overflow-hidden rounded-[24px] border-brutal-lg border-brutal-black bg-white shadow-brutal-xl md:flex-row">
        <section className="relative flex flex-1 flex-col items-center justify-center overflow-hidden border-b-brutal-lg border-brutal-black bg-brutal-blue p-10 md:border-b-0 md:border-r-brutal-lg">
          <div
            aria-hidden="true"
            className="absolute left-[12%] top-[12%] z-0 h-[60px] w-[60px] animate-spin-slow border-brutal border-brutal-black bg-brutal-red [clip-path:polygon(50%_0%,61%_35%,98%_35%,68%_57%,79%_91%,50%_70%,21%_91%,32%_57%,2%_35%,39%_35%)] md:h-[80px] md:w-[80px]"
          />
          <div className="z-10 mb-6 flex w-full max-w-[200px] items-center justify-center rounded-[20px] border-brutal-lg border-brutal-black bg-brutal-light p-6 shadow-brutal-lg md:max-w-[260px]">
            <Image
              src="/logo-qr-persegi.png"
              alt="Logo Bimbingan Belajar Quantum Research"
              width={200}
              height={200}
              className="h-auto w-full object-contain"
              priority
            />
          </div>
          <h1 className="z-10 mb-4 text-center text-[28px] font-black uppercase leading-[1.1] tracking-[2px] text-brutal-light [text-shadow:4px_4px_0_var(--color-brutal-black)] md:text-[42px]">
            Siap Belajar
            <br />
            Hari Ini?
          </h1>
          <p className="z-10 rounded-[8px] border-brutal border-brutal-black bg-brutal-yellow px-4 py-2 text-center text-[14px] font-extrabold uppercase text-brutal-black shadow-brutal md:text-[16px]">
            Masuk ke portal belajarmu sekarang!
          </p>
        </section>

        <section className="flex flex-[1.2] flex-col justify-center bg-brutal-light px-6 py-8 md:px-10 md:py-12">
          <h2 className="mb-8 text-center text-[28px] font-black uppercase text-brutal-black md:text-left md:text-[32px]">
            Yuk, Masuk!
          </h2>
          <Suspense
            fallback={
              <div className="w-full rounded-xl border-brutal border-brutal-black p-4 text-center font-bold shadow-brutal">
                Memuat form...
              </div>
            }
          >
            <LoginForm />
          </Suspense>
          <p className="mt-10 text-center text-[12px] font-extrabold uppercase text-slate-500">
            © <CopyrightYear /> Bimbingan Belajar Quantum Research
          </p>
        </section>
      </div>
    </main>
  );
}