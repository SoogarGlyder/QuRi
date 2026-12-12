// profile/ProfileView.tsx
"use client";

import { Hash, IdCard, MessageCircle, School } from "lucide-react";
import type { ReactNode } from "react";

import type { UserLoginDTO } from "@/features/dashboard";

interface InfoRowProps {
  readonly icon: ReactNode;
  readonly label: string;
  readonly value: string;
  readonly highlight?: boolean;
}

function InfoRow({ icon, label, value, highlight = false }: InfoRowProps) {
  return (
    <div className={`flex items-center justify-between rounded-xl border-[3px] border-brutal-black p-3 shadow-[2px_2px_0_rgba(0,0,0,0.1)] transition-colors sm:p-4 ${highlight ? "bg-blue-100" : "bg-slate-50"}`}>
      <dt className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-slate-600">{icon} {label}</dt>
      <dd className={`m-0 text-right text-sm font-black ${highlight ? "text-brutal-blue" : "text-brutal-black"}`}>{value}</dd>
    </div>
  );
}

interface ProfileViewProps {
  readonly student: Pick<UserLoginDTO, "username" | "participantId" | "phoneNumber" | "studentClass">;
}

export default function ProfileView({ student }: ProfileViewProps) {
  return (
    <dl className="m-0 flex flex-col gap-3">
      <InfoRow icon={<IdCard size={16} aria-hidden="true" />} label="Username" value={`@${student.username}`} highlight />
      <InfoRow icon={<Hash size={16} aria-hidden="true" />} label="ID Peserta" value={student.participantId || "-"} />
      <InfoRow icon={<MessageCircle size={16} aria-hidden="true" />} label="WhatsApp" value={student.phoneNumber || "-"} />
      <InfoRow icon={<School size={16} aria-hidden="true" />} label="Kelas" value={student.studentClass || "Belum Diatur"} />
    </dl>
  );
}