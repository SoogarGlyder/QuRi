// TodayMaterials.tsx
"use client";

import { BookOpen, ExternalLink, FileText, Link2, Video, type LucideIcon } from "lucide-react";
import { useState } from "react";

import PaginationBar from "@/components/ui/PaginationBar";
import { CARD, EMPTY_NOTE, SECTION, SECTION_TITLE } from "@/components/ui/card-styles";
import type { MaterialEntry } from "@/features/dashboard";
import { MATERIAL_TYPE } from "@/features/learning/constants/learning-material.const";
import { DATA_LIMIT } from "@/shared/constants/ui.const";
import { formatFullDate } from "@/shared/utils/display-date.util";
import { paginateData } from "@/shared/utils/format.util";

const MATERIAL_ICON: Readonly<Record<string, LucideIcon>> = {
  [MATERIAL_TYPE.VIDEO]: Video,
  [MATERIAL_TYPE.DOCUMENT]: FileText,
  [MATERIAL_TYPE.LINK]: Link2,
};

interface TodayMaterialsProps {
  readonly materials: readonly MaterialEntry[];
  readonly onOpenMaterial: (url: string, title: string) => void;
}

export default function TodayMaterials({ materials, onOpenMaterial }: TodayMaterialsProps) {
  const [page, setPage] = useState(1);
  const { totalPages, paginatedData } = paginateData(materials, page, DATA_LIMIT.MATERIAL_PAGINATION);

  return (
    <section className={SECTION} aria-labelledby="materials-title">
      <h2 id="materials-title" className={SECTION_TITLE}>
        <BookOpen className="text-brutal-blue" aria-hidden="true" /> Latihan Untukmu
      </h2>

      {paginatedData.length === 0 ? (
        <p className={EMPTY_NOTE}>Belum ada latihan untukmu. Ayo Konsul!</p>
      ) : (
        <>
          <ul className="m-0 flex list-none flex-col gap-4 p-0 px-4">
            {paginatedData.map((material) => {
              const Icon = MATERIAL_ICON[material.materialType] ?? Link2;

              return (
                <li key={material._id} className={`${CARD} flex items-center gap-3 bg-white p-4`}>
                  <div className="shrink-0 rounded-xl border-2 border-brutal-blue bg-blue-50 p-2.5 text-brutal-blue">
                    <Icon size={18} aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="m-0 mb-1 truncate text-sm font-black uppercase text-brutal-black">{material.title}</h3>
                    <p className="m-0 truncate text-[11px] font-black uppercase tracking-wide text-slate-400">
                      {material.creatorName ?? "Pengajar"}{material.createdAt ? ` · ${formatFullDate(material.createdAt)}` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenMaterial(material.url, material.title)}
                    aria-label={`Buka latihan ${material.title}`}
                    className="brutal-btn flex shrink-0 items-center gap-1.5 border-brutal bg-brutal-blue px-4 py-2 text-xs text-white shadow-brutal-sm hover:-translate-y-0.5 active:translate-y-0.5"
                  >
                    Buka <ExternalLink size={12} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
          {totalPages > 1 ? (
            <div className="mt-4 flex w-full justify-center">
              <PaginationBar totalPages={totalPages} currentPage={page} onPageChange={setPage} />
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}