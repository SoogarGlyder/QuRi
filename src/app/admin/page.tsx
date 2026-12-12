// app/admin/page.tsx (sementara, sampai UI admin dikerjakan)
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { ROUTE } from "@/core/config/routes.const";
import { logoutUser } from "@/features/auth/actions/auth.action";

export const metadata: Metadata = { title: "Panel Admin" };

async function signOut(): Promise<void> {
  "use server";

  await logoutUser();
  redirect(ROUTE.LOGIN);
}

export default function AdminPlaceholderPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-brutal-bg-main p-4">
      <div className="brutal-panel max-w-md bg-brutal-light p-6 text-center shadow-brutal-lg">
        <h1 className="mb-2 text-2xl font-black uppercase text-brutal-black">Panel Admin</h1>
        <p className="mb-4 font-bold text-slate-800">Antarmuka admin sedang disiapkan.</p>
        <form action={signOut}>
          <button type="submit" className="brutal-btn bg-brutal-red px-6 py-3 text-white">
            Keluar
          </button>
        </form>
      </div>
    </main>
  );
}