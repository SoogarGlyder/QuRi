"use client";

import { BookOpen, ExternalLink, X } from "lucide-react";
import { memo, useId } from "react";

import Dialog from "@/components/ui/Dialog";
import { resolveMaterialDisplay } from "@/features/cbt/utils/embed-policy.util";

interface MaterialIframeModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly materialUrl: string;
  readonly materialTitle: string;
}

const LINK_CLASS =
  "brutal-btn inline-flex items-center justify-center gap-2 border-[3px] bg-brutal-yellow px-4 py-2 text-xs text-brutal-black shadow-brutal-sm";

const MaterialIframeModal = memo(function MaterialIframeModal({ isOpen, onClose, materialUrl, materialTitle }: MaterialIframeModalProps) {
  const titleId = useId();
  if (!materialUrl) return null;

  const display = resolveMaterialDisplay(materialUrl);
  const openHref = display.kind === "embed" ? materialUrl : display.kind === "external" ? display.href : null;

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      labelledBy={titleId}
      panelClassName="flex h-[85dvh] w-full max-w-[448px] flex-col overflow-hidden rounded-2xl border-4 border-brutal-black bg-brutal-light shadow-brutal-yellow outline-none"
    >
      <div className="flex items-center justify-between gap-3 border-b-4 border-brutal-black bg-brutal-blue p-4 text-white">
        <div className="min-w-0">
          <h2 id={titleId} className="m-0 flex items-center gap-2 truncate text-sm font-black uppercase">
            <BookOpen className="shrink-0" size={16} aria-hidden="true" /> {materialTitle}
          </h2>
          <p className="m-0 mt-0.5 text-[11px] font-bold uppercase tracking-wider text-yellow-300">Sumber eksternal</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup materi"
          className="flex size-10 shrink-0 items-center justify-center rounded-xl border-[3px] border-brutal-black bg-brutal-red text-white shadow-brutal-sm active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
        >
          <X size={20} aria-hidden="true" />
        </button>
      </div>

      <div className="relative flex-1 bg-white">
        {display.kind === "embed" ? (
          <iframe
            src={display.src}
            title={`Konten materi: ${materialTitle}`}
            sandbox={display.sandbox}
            referrerPolicy="no-referrer"
            loading="lazy"
            allow="encrypted-media; picture-in-picture"
            allowFullScreen
            className="m-0 size-full border-none p-0"
          />
        ) : (
          <div className="flex size-full flex-col items-center justify-center gap-4 p-6 text-center">
            <p className="m-0 text-sm font-bold text-slate-700">
              {display.kind === "external"
                ? "Materi ini dibuka di tab baru karena tidak bisa ditampilkan di dalam aplikasi."
                : "Tautan materi ini tidak aman dan tidak bisa dibuka."}
            </p>
          </div>
        )}
      </div>

      {openHref !== null ? (
        <div className="flex justify-center border-t-4 border-brutal-black bg-white p-3">
          <a href={openHref} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
            <ExternalLink size={14} aria-hidden="true" /> Buka di tab baru
          </a>
        </div>
      ) : null}
    </Dialog>
  );
});

export default MaterialIframeModal;