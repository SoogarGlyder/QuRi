// StudentBottomNav.tsx
"use client";

import { CalendarCheck, History, House, QrCode, RefreshCw, UserRound, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { UI_CONFIG } from "@/shared/constants/ui.const";

export type TabType = "home" | "class" | "scan" | "consul" | "profile";
type SideTab = Exclude<TabType, "scan">;

interface NavItem {
  readonly key: SideTab;
  /** Teks yang terlihat sekaligus nama aksesibelnya (WCAG 2.5.3). */
  readonly label: string;
  readonly Icon: LucideIcon;
}

const NAV_ITEMS: readonly NavItem[] = [
  { key: "home", label: "Beranda", Icon: House },
  { key: "class", label: "Kelas", Icon: CalendarCheck },
  { key: "consul", label: "Konsul", Icon: History },
  { key: "profile", label: "Profil", Icon: UserRound },
];
const LEFT_ITEMS = NAV_ITEMS.slice(0, 2);
const RIGHT_ITEMS = NAV_ITEMS.slice(2);
const TAB_BUTTON = "group flex w-1/5 cursor-pointer flex-col items-center border-none bg-transparent p-2 text-sm font-black uppercase tracking-wider transition-colors duration-150";

interface StudentBottomNavProps {
  readonly activeTab: TabType;
  readonly onTabChange: (tab: TabType) => void;
}

export default function StudentBottomNav({ activeTab, onTabChange }: StudentBottomNavProps) {
  const router = useRouter();
  const [isRefreshing, setIsRefreshing] = useState(false);

  useEffect(() => {
    if (!isRefreshing) return;

    const timer = setTimeout(() => setIsRefreshing(false), UI_CONFIG.REFRESH_COOLDOWN_MS);

    return () => clearTimeout(timer);
  }, [isRefreshing]);

  // Menekan tab yang sedang aktif memperbarui data (dengan jeda agar tidak bisa di-spam).
  const handleTabClick = (target: TabType): void => {
    if (activeTab !== target) {
      onTabChange(target);
      return;
    }
    if (isRefreshing) return;

    setIsRefreshing(true);
    router.refresh();
  };

  const renderItem = ({ key, label, Icon }: NavItem) => {
    const isActive = activeTab === key;

    return (
      <button
        key={key}
        type="button"
        onClick={() => handleTabClick(key)}
        aria-current={isActive ? "true" : undefined}
        className={`${TAB_BUTTON} ${isActive ? "text-brutal-blue" : "text-slate-400 hover:text-slate-600"}`}
      >
        {isActive && isRefreshing ? (
          <RefreshCw className="mb-1.5 shrink-0 motion-safe:animate-spin" size={28} aria-hidden="true" />
        ) : (
          <Icon className="mb-1.5 shrink-0 transition-transform duration-100 group-active:scale-90" size={28} aria-hidden="true" />
        )}
        <span className="text-[10px] tracking-widest">{label}</span>
      </button>
    );
  };

  return (
    <nav
      aria-label="Navigasi utama siswa"
      className="app-column fixed inset-x-0 bottom-0 z-50 flex items-center justify-around border-t-4 border-brutal-black bg-white py-3 pb-[max(12px,env(safe-area-inset-bottom))] shadow-[0_-4px_0_rgba(15,23,42,0.05)]"
    >
      {LEFT_ITEMS.map(renderItem)}

      <div className="relative -mt-10 flex w-1/5 justify-center">
        <button
          type="button"
          onClick={() => handleTabClick("scan")}
          aria-label="Pindai QR"
          aria-current={activeTab === "scan" ? "true" : undefined}
          className={`flex size-[70px] cursor-pointer items-center justify-center rounded-2xl border-4 border-brutal-black text-white shadow-brutal transition-all duration-100 active:translate-x-1 active:translate-y-1 active:shadow-none ${activeTab === "scan" ? "bg-brutal-red" : "bg-brutal-blue"}`}
        >
          <QrCode size={32} aria-hidden="true" />
        </button>
      </div>

      {RIGHT_ITEMS.map(renderItem)}

      <p role="status" className="sr-only">{isRefreshing ? "Memperbarui data..." : ""}</p>
    </nav>
  );
}