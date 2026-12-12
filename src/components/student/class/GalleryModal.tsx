// class/GalleryModal.tsx
"use client";

import { BookMarked, RotateCcw, TriangleAlert, X, ZoomIn, ZoomOut } from "lucide-react";
import { useId, useState } from "react";
import { TransformComponent, TransformWrapper } from "react-zoom-pan-pinch";

import Dialog from "@/components/ui/Dialog";
import { formatFullDate } from "@/shared/utils/display-date.util";
import { isTrustedPhotoUrl } from "@/shared/utils/photo-url.util";

export interface GalleryDataDTO {
  readonly subjectName: string;
  readonly date: string;
  readonly chapter?: string | undefined;
  readonly subChapter?: string | undefined;
  readonly photos: readonly string[];
}

interface GalleryModalProps {
  readonly activeGallery: GalleryDataDTO | null;
  readonly onClose: () => void;
}

const TOOL_BUTTON =
  "flex size-12 cursor-pointer items-center justify-center rounded-xl border-[3px] border-brutal-black bg-white text-brutal-black shadow-brutal-sm transition-all hover:bg-slate-100 active:translate-y-0.5 active:shadow-none";

export default function GalleryModal({ activeGallery, onClose }: GalleryModalProps) {
  const titleId = useId();
  const zoomTitleId = useId();
  const [zoomed, setZoomed] = useState<{ readonly url: string; readonly index: number; readonly total: number } | null>(null);

  if (activeGallery === null) return null;

  // Hanya foto dari penyimpanan resmi yang dirender (data lama bisa menyimpan host lain).
  const photos = activeGallery.photos.filter(isTrustedPhotoUrl);

  return (
    <>
      <Dialog
        isOpen
        onClose={onClose}
        labelledBy={titleId}
        backdropClassName="fixed inset-0 flex items-center justify-center bg-slate-900/80 p-6 backdrop-blur-sm"
        panelClassName="flex max-h-[85dvh] w-full max-w-[448px] animate-slide-up flex-col overflow-hidden rounded-2xl border-4 border-brutal-black bg-brutal-light shadow-brutal-yellow outline-none"
      >
        <div className="flex items-center justify-between border-b-4 border-brutal-black bg-brutal-blue p-4 px-5 text-white">
          <div className="flex min-w-0 flex-col">
            <h2 id={titleId} className="m-0 truncate text-base font-black uppercase">Catatan {activeGallery.subjectName}</h2>
            <span className="mt-0.5 text-xs font-extrabold tracking-wide text-yellow-300">{formatFullDate(activeGallery.date)}</span>
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup galeri" className="flex size-10 shrink-0 items-center justify-center rounded-xl border-[3px] border-brutal-black bg-brutal-red text-white shadow-brutal-sm active:translate-x-0.5 active:translate-y-0.5 active:shadow-none">
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-1 flex-col overflow-y-auto p-5">
          <div className="mb-5 flex items-start gap-3 rounded-xl border-[3px] border-brutal-black bg-yellow-100 p-4 shadow-brutal">
            <BookMarked className="mt-1 shrink-0 text-brutal-blue" size={30} aria-hidden="true" />
            <div>
              <h3 className="m-0 mb-1 text-base font-black uppercase leading-tight text-brutal-black">{activeGallery.chapter || "Materi Kelas"}</h3>
              <p className="m-0 text-sm font-bold leading-snug text-slate-600">{activeGallery.subChapter || "-"}</p>
            </div>
          </div>

          {photos.length === 0 ? (
            <div className="mt-2 flex flex-col items-center justify-center rounded-xl border-4 border-dashed border-brutal-black bg-slate-100 px-5 py-10 text-center">
              <TriangleAlert className="mb-2 text-brutal-yellow" size={48} aria-hidden="true" />
              <h3 className="mb-1 mt-2 font-black uppercase text-brutal-black">Foto Tidak Tersedia</h3>
              <p className="m-0 text-sm font-bold text-slate-600">Pengajar belum mengunggah catatan untuk sesi ini.</p>
            </div>
          ) : (
            <ul className="m-0 mt-2 flex list-none flex-col gap-6 p-0">
              {photos.map((url, index) => (
                <li key={url}>
                  <button
                    type="button"
                    onClick={() => setZoomed({ url, index: index + 1, total: photos.length })}
                    aria-label={`Perbesar catatan papan ${index + 1} dari ${photos.length}`}
                    className="group relative m-0 w-full cursor-pointer overflow-hidden rounded-xl border-4 border-brutal-black bg-brutal-black p-0 text-left focus-visible:outline-4 focus-visible:outline-brutal-blue"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt={`Catatan papan ${index + 1}`} loading="lazy" decoding="async" className="block h-auto w-full opacity-90 transition-opacity group-hover:opacity-60" />
                    <span className="pointer-events-none absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center gap-2 rounded-xl bg-brutal-black/80 px-4 py-2 text-sm font-black text-white opacity-0 transition-opacity group-hover:opacity-100">
                      <ZoomIn size={16} aria-hidden="true" /> ZOOM
                    </span>
                    <span className="absolute bottom-2 left-2 z-10 rounded-lg border border-slate-600/50 bg-brutal-black/90 px-2.5 py-1 text-xs font-black text-white">{index + 1} / {photos.length}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Dialog>

      {zoomed !== null ? (
        <Dialog
          isOpen
          onClose={() => setZoomed(null)}
          labelledBy={zoomTitleId}
          layer="top"
          dismissOnBackdrop={false}
          backdropClassName="fixed inset-0 flex flex-col bg-slate-900/95"
          panelClassName="flex size-full flex-col outline-none"
        >
          <div className="flex items-center justify-between border-b-2 border-white/10 p-4 px-5 text-white">
            <h2 id={zoomTitleId} className="text-sm font-black uppercase tracking-widest md:text-base">Foto papan ({zoomed.index} dari {zoomed.total})</h2>
            <button type="button" onClick={() => setZoomed(null)} aria-label="Tutup zoom foto" className="flex cursor-pointer items-center gap-2 rounded-lg border-2 border-white bg-brutal-red px-4 py-2 text-sm font-black text-white hover:bg-red-600">
              <X size={18} aria-hidden="true" /> TUTUP
            </button>
          </div>

          <div className="relative flex flex-1 items-center justify-center overflow-hidden">
            <TransformWrapper initialScale={1} minScale={0.5} maxScale={5} centerZoomedOut pinch={{ step: 5 }} wheel={{ step: 0.1 }}>
              {({ zoomIn, zoomOut, resetTransform }) => (
                <>
                  <div className="absolute bottom-10 left-1/2 z-10 flex -translate-x-1/2 gap-3 rounded-2xl border border-white/20 bg-white/10 p-3 backdrop-blur-md">
                    <button type="button" onClick={() => zoomOut()} aria-label="Perkecil" className={TOOL_BUTTON}><ZoomOut size={22} aria-hidden="true" /></button>
                    <button type="button" onClick={() => resetTransform()} aria-label="Atur ulang zoom" className={TOOL_BUTTON}><RotateCcw size={22} aria-hidden="true" /></button>
                    <button type="button" onClick={() => zoomIn()} aria-label="Perbesar" className={`${TOOL_BUTTON} bg-brutal-yellow hover:bg-yellow-400`}><ZoomIn size={22} aria-hidden="true" /></button>
                  </div>
                  <TransformComponent wrapperClass="size-full! flex items-center justify-center" contentClass="size-full! flex items-center justify-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={zoomed.url} alt={`Foto papan ${zoomed.index}, ukuran penuh`} className="block max-h-full max-w-full cursor-grab object-contain active:cursor-grabbing" />
                  </TransformComponent>
                </>
              )}
            </TransformWrapper>
          </div>
        </Dialog>
      ) : null}
    </>
  );
}