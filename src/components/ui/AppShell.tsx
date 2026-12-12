// components/ui/AppShell.tsx
import type { ReactNode } from "react";

interface AppShellProps {
  readonly children: ReactNode;
  readonly navigation: ReactNode;
}

/** Kontainer mobile-first yang dipakai portal siswa dan guru. */
export default function AppShell({ children, navigation }: AppShellProps) {
  return (
    <div className="relative mx-auto flex min-h-dvh max-w-[448px] flex-col overflow-x-hidden border-x-4 border-brutal-black bg-brutal-light bg-[radial-gradient(#d1d5db_2px,transparent_2px)] bg-[size:24px_24px] pb-28 shadow-brutal-xl selection:bg-brutal-yellow selection:text-brutal-black">
      <main className="relative w-full flex-1">{children}</main>
      {navigation}
    </div>
  );
}