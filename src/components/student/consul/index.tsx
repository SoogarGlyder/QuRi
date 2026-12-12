// consul/index.tsx
"use client";

import { PackageOpen } from "lucide-react";
import { useState } from "react";

import ConsulFilter from "@/components/student/consul/ConsulFilter";
import RecordCard from "@/components/student/consul/RecordCard";
import PaginationBar from "@/components/ui/PaginationBar";
import PortalHeader from "@/components/ui/PortalHeader";
import {
  buildConsultationRecords,
  EMPTY_FILTERS,
  filterConsultationRecords,
  listFilterOptions,
  summarizeRecords,
  type ConsultationFilters,
} from "@/features/attendance/utils/consultation-records.util";
import type { StudySessionEntry } from "@/features/dashboard";
import { DATA_LIMIT } from "@/shared/constants/ui.const";
import { paginateData } from "@/shared/utils/format.util";

interface StudentConsulTabProps {
  readonly history: readonly StudySessionEntry[];
}

export default function StudentConsulTab({ history }: StudentConsulTabProps) {
  const [filters, setFilters] = useState<ConsultationFilters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [openRecordId, setOpenRecordId] = useState<string | null>(null);

  const records = buildConsultationRecords(history);
  const displayed = filterConsultationRecords(records, filters);
  const { totalPages, paginatedData } = paginateData(displayed, page, DATA_LIMIT.CONSUL_PAGINATION);

  const handleFilterChange = (key: keyof ConsultationFilters, value: string): void => {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  };

  return (
    <div className="overflow-y-auto pb-24">
      <PortalHeader title="Record Konsul" />
      <ConsulFilter filters={filters} options={listFilterOptions(records)} summary={summarizeRecords(displayed)} onChange={handleFilterChange} />

      <div className="flex-1 px-4 pb-6">
        {paginatedData.length === 0 ? (
          <div className="mt-6 flex flex-col items-center p-10 text-center">
            <PackageOpen className="mb-4 text-slate-400" size={60} aria-hidden="true" />
            <p className="text-base font-black uppercase text-brutal-black">Belum ada record konsul.</p>
          </div>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-6 p-0">
            {paginatedData.map((record) => (
              <li key={record.id}>
                <RecordCard record={record} isOpen={openRecordId === record.id} onToggle={(id) => setOpenRecordId((current) => (current === id ? null : id))} />
              </li>
            ))}
          </ul>
        )}

        {totalPages > 1 ? (
          <div className="mt-6 flex justify-center">
            <PaginationBar totalPages={totalPages} currentPage={page} onPageChange={setPage} />
          </div>
        ) : null}
      </div>
    </div>
  );
}