// profile/ProfileCard.tsx
"use client";

import { Eye, EyeOff, KeyRound, PenLine, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";

import ProfileView from "@/components/student/profile/ProfileView";
import { changeOwnPassword, updateOwnProfile } from "@/features/users/actions/profile.action";
import { PROFILE_UI_MESSAGE } from "@/features/auth/constants/profile-ui-message.const";
import { validatePasswordChange } from "@/features/auth/utils/password-form.util";
import type { UserLoginDTO } from "@/features/dashboard";

type Mode = "view" | "profile" | "password";
interface Notice { readonly text: string; readonly isError: boolean }

const FIELD =
  "w-full rounded-xl border-[3px] border-brutal-black bg-slate-50 p-3 text-sm font-black text-brutal-black shadow-brutal-sm outline-none transition-all placeholder:font-bold placeholder:text-slate-400 focus:translate-x-px focus:translate-y-px focus:bg-blue-50 focus:shadow-none";
const LABEL = "text-xs font-black uppercase tracking-wide text-slate-600";
const SUBMIT = "brutal-btn mt-2 w-full border-[3px] bg-brutal-blue p-4 text-sm text-white shadow-brutal hover:-translate-y-0.5 active:translate-x-1 active:translate-y-1 disabled:bg-slate-400";

interface PasswordFieldProps {
  readonly label: string;
  readonly value: string;
  readonly autoComplete: "current-password" | "new-password";
  readonly onChange: (value: string) => void;
}

function PasswordField({ label, value, autoComplete, onChange }: PasswordFieldProps) {
  const id = useId();
  const [isVisible, setIsVisible] = useState(false);

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className={LABEL}>{label}</label>
      <div className="relative">
        <input id={id} type={isVisible ? "text" : "password"} autoComplete={autoComplete} value={value} onChange={(event) => onChange(event.target.value)} className={`${FIELD} pr-12`} />
        <button
          type="button"
          onClick={() => setIsVisible((visible) => !visible)}
          aria-label={isVisible ? `Sembunyikan ${label.toLowerCase()}` : `Tampilkan ${label.toLowerCase()}`}
          aria-pressed={isVisible}
          className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-brutal-black"
        >
          {isVisible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
        </button>
      </div>
    </div>
  );
}

export default function ProfileCard({ student }: { readonly student: UserLoginDTO }) {
  const router = useRouter();
  const nameId = useId();
  const phoneId = useId();

  const [mode, setMode] = useState<Mode>("view");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [name, setName] = useState(student.name);
  const [phoneNumber, setPhoneNumber] = useState(student.phoneNumber);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");

  const openMode = (next: Mode): void => {
    setMode((current) => (current === next ? "view" : next));
    setNotice(null);
    setName(student.name);
    setPhoneNumber(student.phoneNumber);
    setCurrentPassword("");
    setNewPassword("");
    setConfirmation("");
  };

  const run = async (task: () => Promise<{ readonly ok: boolean; readonly message: string }>): Promise<void> => {
    setIsSaving(true);
    setNotice({ text: PROFILE_UI_MESSAGE.SAVING, isError: false });

    try {
      const response = await task();

      setNotice({ text: response.message, isError: !response.ok });
      if (response.ok) {
        setMode("view");
        setCurrentPassword("");
        setNewPassword("");
        setConfirmation("");
        router.refresh();
      }
    } catch {
      setNotice({ text: PROFILE_UI_MESSAGE.NETWORK, isError: true });
    } finally {
      setIsSaving(false);
    }
  };

  const handleProfileSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (name.trim() === "") {
      setNotice({ text: PROFILE_UI_MESSAGE.NAME_REQUIRED, isError: true });
      return;
    }

    void run(() => updateOwnProfile({ name, phoneNumber }));
  };

  const handlePasswordSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();

    const error = validatePasswordChange({ currentPassword, newPassword, confirmation });
    if (error !== null) {
      setNotice({ text: error, isError: true });
      return;
    }

    void run(() => changeOwnPassword({ currentPassword, newPassword }));
  };

  return (
    <div className="relative z-10 mx-4 mb-8 mt-6 rounded-2xl border-[3px] border-brutal-black bg-white p-5 text-brutal-black shadow-brutal-lg">
      <div className="mb-5 flex items-center justify-between gap-2 border-b-[3px] border-brutal-black pb-4">
        <h2 className="m-0 truncate pr-2 text-xl font-black uppercase tracking-tight">{student.name}</h2>
        <div className="flex shrink-0 gap-2">
          <button type="button" onClick={() => openMode("profile")} aria-label={mode === "profile" ? "Batalkan ubah profil" : "Ubah profil"} aria-pressed={mode === "profile"} className={`brutal-btn border-[3px] p-2.5 shadow-brutal-sm active:translate-x-0.5 active:translate-y-0.5 ${mode === "profile" ? "bg-brutal-red text-white" : "bg-brutal-yellow text-brutal-black"}`}>
            {mode === "profile" ? <X size={18} aria-hidden="true" /> : <PenLine size={18} aria-hidden="true" />}
          </button>
          <button type="button" onClick={() => openMode("password")} aria-label={mode === "password" ? "Batalkan ganti kata sandi" : "Ganti kata sandi"} aria-pressed={mode === "password"} className={`brutal-btn border-[3px] p-2.5 shadow-brutal-sm active:translate-x-0.5 active:translate-y-0.5 ${mode === "password" ? "bg-brutal-red text-white" : "bg-brutal-yellow text-brutal-black"}`}>
            {mode === "password" ? <X size={18} aria-hidden="true" /> : <KeyRound size={18} aria-hidden="true" />}
          </button>
        </div>
      </div>

      <div role="status" aria-live="polite">
        {notice !== null ? (
          <p className={`mb-5 rounded-xl border-[3px] p-3 text-center text-xs font-black uppercase shadow-brutal-sm ${notice.isError ? "border-brutal-red bg-red-200 text-red-800" : "border-green-600 bg-green-200 text-green-900"}`}>{notice.text}</p>
        ) : null}
      </div>

      {mode === "view" ? <ProfileView student={student} /> : null}

      {mode === "profile" ? (
        <form onSubmit={handleProfileSubmit} className="flex flex-col gap-4" noValidate>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={nameId} className={LABEL}>Nama</label>
            <input id={nameId} type="text" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} className={FIELD} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={phoneId} className={LABEL}>Nomor WhatsApp</label>
            <input id={phoneId} type="tel" inputMode="tel" autoComplete="tel" value={phoneNumber} onChange={(event) => setPhoneNumber(event.target.value)} className={FIELD} />
          </div>
          <button type="submit" disabled={isSaving} className={SUBMIT}>{isSaving ? "Menyimpan..." : "Simpan Perubahan"}</button>
        </form>
      ) : null}

      {mode === "password" ? (
        <form onSubmit={handlePasswordSubmit} className="flex flex-col gap-4" noValidate>
          <PasswordField label="Kata Sandi Saat Ini" value={currentPassword} autoComplete="current-password" onChange={setCurrentPassword} />
          <PasswordField label="Kata Sandi Baru" value={newPassword} autoComplete="new-password" onChange={setNewPassword} />
          <PasswordField label="Ulangi Kata Sandi Baru" value={confirmation} autoComplete="new-password" onChange={setConfirmation} />
          <button type="submit" disabled={isSaving} className={SUBMIT}>{isSaving ? "Menyimpan..." : "Ganti Kata Sandi"}</button>
        </form>
      ) : null}
    </div>
  );
}