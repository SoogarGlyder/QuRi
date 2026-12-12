// profile/LogoutSection.tsx
"use client";

import { LogOut } from "lucide-react";
import { useState } from "react";

import LogoutModal from "@/components/ui/LogoutModal";

export default function LogoutSection({ onClickLogout }: { readonly onClickLogout: () => void }) {
  const [isModalOpen, setIsModalOpen] = useState(false);

  return (
    <div className="mx-4 mb-8 mt-6">
      <button
        type="button"
        onClick={() => setIsModalOpen(true)}
        className="brutal-btn flex w-full items-center justify-center gap-3 border-[3px] bg-brutal-red p-4 text-white shadow-brutal hover:-translate-y-0.5 active:translate-x-1 active:translate-y-1"
      >
        <LogOut size={20} aria-hidden="true" /> LOG OUT
      </button>
      <LogoutModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} onConfirm={onClickLogout} />
    </div>
  );
}