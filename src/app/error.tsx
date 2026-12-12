// app/error.tsx
"use client";

interface ErrorPageProps {
  readonly error: Error & { digest?: string };
  readonly reset: () => void;
}

export default function ErrorPage({ error, reset }: ErrorPageProps) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-brutal-bg-main p-4">
      <div role="alert" className="brutal-panel max-w-md bg-red-100 p-6 text-center shadow-brutal-lg">
        <h1 className="mb-2 text-2xl font-black uppercase text-brutal-black">Ups, Gangguan Sistem!</h1>
        <p className="mb-4 font-bold text-slate-800">Kami kesulitan mengambil data berandamu saat ini.</p>
        <button type="button" onClick={reset} className="brutal-btn bg-brutal-blue px-6 py-3 text-white">
          Coba Lagi
        </button>
        {error.digest ? <p className="mt-4 text-xs font-bold text-slate-600">Kode: {error.digest}</p> : null}
      </div>
    </main>
  );
}