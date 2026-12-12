// components/ui/Dialog.tsx
"use client";

import type { ReactNode } from "react";

import { useModalBehavior } from "@/shared/hooks/use-modal-behavior";

interface DialogProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  /** id elemen judul di dalam `children`. */
  readonly labelledBy: string;
  readonly role?: "dialog" | "alertdialog";
  readonly layer?: "base" | "top";
  readonly closeOnEscape?: boolean;
  readonly dismissOnBackdrop?: boolean;
  readonly backdropClassName?: string;
  readonly panelClassName?: string;
  readonly children: ReactNode;
}

const DEFAULT_BACKDROP = "fixed inset-0 flex items-center justify-center bg-black/80 p-5 backdrop-blur-sm";

/** Dialog bersama: kunci scroll, jebakan fokus, pemulihan fokus, dan Escape ditangani hook modal. */
export default function Dialog({
  isOpen,
  onClose,
  labelledBy,
  role = "dialog",
  layer = "base",
  closeOnEscape = true,
  dismissOnBackdrop = true,
  backdropClassName,
  panelClassName,
  children,
}: DialogProps) {
  const panelRef = useModalBehavior<HTMLDivElement>(isOpen, onClose, { closeOnEscape });
  if (!isOpen) return null;

  return (
    <div
      className={`${backdropClassName ?? DEFAULT_BACKDROP} ${layer === "top" ? "z-modal-top" : "z-modal"}`}
      onClick={dismissOnBackdrop ? onClose : undefined}
    >
      <div
        ref={panelRef}
        role={role}
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
        className={panelClassName}
      >
        {children}
      </div>
    </div>
  );
}