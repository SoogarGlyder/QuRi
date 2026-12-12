// components/login/LoginForm.tsx
"use client";

import { Eye, EyeOff, Lock, LogIn, UserRound } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useState, type ChangeEvent, type FormEvent } from "react";

import { ROUTE, SESSION_CLEARED_PARAM } from "@/core/config/routes.const";
import { loginUser, logoutUser } from "@/features/auth/actions/auth.action";
import { LOGIN_UI_MESSAGE } from "@/features/auth/constants/login-ui-message.const";
import { SYSTEM_MESSAGE } from "@/shared/constants/ui.const";

type NotificationType = "error" | "info" | "success";

interface Notification {
  readonly text: string;
  readonly type: NotificationType;
}

const NOTIFICATION_BASE =
  "mt-6 rounded-[12px] border-brutal border-brutal-black p-[14px] text-center text-[14px] font-black uppercase tracking-wide shadow-brutal";
const NOTIFICATION_CLASS: Readonly<Record<NotificationType, string>> = {
  error: `${NOTIFICATION_BASE} bg-red-500 text-white`,
  info: `${NOTIFICATION_BASE} bg-yellow-200 text-brutal-black`,
  success: `${NOTIFICATION_BASE} bg-green-400 text-brutal-black`,
};

const FIELD_CLASS =
  "peer w-full rounded-[12px] border-brutal border-brutal-black bg-slate-100 py-4 pl-[48px] pr-[45px] text-[16px] font-extrabold text-brutal-black shadow-brutal outline-none transition-all placeholder:text-slate-400 focus:border-brutal-blue focus:bg-blue-100 focus:shadow-brutal-lg";
const FIELD_ICON_CLASS =
  "absolute left-4 z-20 flex items-center text-brutal-black transition-all duration-200 peer-focus:-rotate-6 peer-focus:scale-110 peer-focus:text-brutal-red";

export default function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const identifierId = useId();
  const passwordId = useId();

  const isSessionCleared = searchParams.get(SESSION_CLEARED_PARAM.KEY) === SESSION_CLEARED_PARAM.VALUE;

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [notification, setNotification] = useState<Notification | null>(() =>
    isSessionCleared ? { text: SYSTEM_MESSAGE.SESSION_EXPIRED, type: "error" } : null,
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);

  // Cookie sesi yang sudah tidak berlaku dibersihkan, lalu parameter dihapus dari alamat.
  useEffect(() => {
    if (!isSessionCleared) return;

    void logoutUser().finally(() => router.replace(ROUTE.LOGIN));
  }, [isSessionCleared, router]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();

    if (identifier.trim() === "" || password === "") {
      setNotification({ text: LOGIN_UI_MESSAGE.REQUIRED, type: "error" });
      return;
    }

    setIsSubmitting(true);
    setNotification({ text: LOGIN_UI_MESSAGE.CHECKING, type: "info" });

    try {
      const result = await loginUser({ identifier, password });

      if (result.ok) {
        // Tombol tetap terkunci sampai halaman berpindah.
        setNotification({ text: LOGIN_UI_MESSAGE.SUCCESS, type: "success" });
        router.replace(result.data?.redirectTo ?? ROUTE.HOME);
        return;
      }

      setNotification({ text: result.message || LOGIN_UI_MESSAGE.FAILED, type: "error" });
    } catch {
      setNotification({ text: LOGIN_UI_MESSAGE.NETWORK, type: "error" });
    }

    setIsSubmitting(false);
  };

  const clearNotification = (): void => setNotification(null);

  const handleIdentifierChange = (event: ChangeEvent<HTMLInputElement>): void => {
    setIdentifier(event.target.value);
    clearNotification();
  };

  const handlePasswordChange = (event: ChangeEvent<HTMLInputElement>): void => {
    setPassword(event.target.value);
    clearNotification();
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="w-full">
      <div className="relative mb-6">
        <label htmlFor={identifierId} className="mb-2 block text-[14px] font-black uppercase tracking-wide text-brutal-black">
          Username atau Nomor HP
        </label>
        <div className="relative flex items-center">
          <input
            id={identifierId}
            name="identifier"
            type="text"
            required
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="Ketik username kamu..."
            value={identifier}
            onChange={handleIdentifierChange}
            disabled={isSubmitting}
            className={FIELD_CLASS}
          />
          <div className={FIELD_ICON_CLASS}>
            <UserRound size={18} aria-hidden="true" />
          </div>
        </div>
      </div>

      <div className="relative mb-6">
        <label htmlFor={passwordId} className="mb-2 block text-[14px] font-black uppercase tracking-wide text-brutal-black">
          Kata Sandi
        </label>
        <div className="relative flex items-center">
          <input
            id={passwordId}
            name="password"
            type={isPasswordVisible ? "text" : "password"}
            required
            autoComplete="current-password"
            placeholder="••••••••"
            value={password}
            onChange={handlePasswordChange}
            disabled={isSubmitting}
            className={FIELD_CLASS}
          />
          <div className={FIELD_ICON_CLASS}>
            <Lock size={18} aria-hidden="true" />
          </div>
          <button
            type="button"
            onClick={() => setIsPasswordVisible((visible) => !visible)}
            aria-label={isPasswordVisible ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
            aria-pressed={isPasswordVisible}
            className="absolute right-3 z-30 p-1 text-brutal-black transition-transform active:scale-90"
          >
            {isPasswordVisible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
          </button>
        </div>

        <div className="mt-2 flex justify-end">
          <button
            type="button"
            onClick={() => setNotification({ text: LOGIN_UI_MESSAGE.FORGOT_PASSWORD, type: "info" })}
            className="text-[13px] font-extrabold text-brutal-blue underline decoration-2 underline-offset-4 transition-colors hover:text-brutal-red hover:decoration-brutal-red"
          >
            Lupa Kata Sandi?
          </button>
        </div>
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className={`mt-6 flex w-full items-center justify-center gap-2 rounded-[12px] border-brutal border-brutal-black p-4 text-[18px] font-black uppercase tracking-[1px] transition-all duration-100 ${
          isSubmitting
            ? "animate-brutal-shimmer cursor-not-allowed bg-blue-300 text-brutal-black [background-image:repeating-linear-gradient(45deg,#60a5fa_25%,transparent_25%,transparent_50%,#60a5fa_50%,#60a5fa_75%,transparent_75%,transparent)] [background-size:40px_40px]"
            : "bg-brutal-blue text-white shadow-brutal-lg hover:bg-blue-700 active:translate-x-[6px] active:translate-y-[6px] active:shadow-none"
        }`}
      >
        {isSubmitting ? (
          "Membuka Gerbang..."
        ) : (
          <>
            Masuk <LogIn size={20} aria-hidden="true" />
          </>
        )}
      </button>

      {/* Live region SELALU ada di DOM: pembaca layar hanya mengumumkan perubahan isi, bukan elemen yang baru muncul. */}
      <div aria-live="polite" aria-atomic="true">
        {notification ? (
          <p role={notification.type === "error" ? "alert" : undefined} className={NOTIFICATION_CLASS[notification.type]}>
            {notification.text}
          </p>
        ) : null}
      </div>
    </form>
  );
}