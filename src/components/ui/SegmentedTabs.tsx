// components/ui/SegmentedTabs.tsx
"use client";

import type { KeyboardEvent, ReactNode } from "react";

export interface TabDefinition<T extends string> {
  readonly value: T;
  readonly label: string;
  readonly icon?: ReactNode;
}

interface SegmentedTabsProps<T extends string> {
  readonly tabs: readonly TabDefinition<T>[];
  readonly value: T;
  readonly onChange: (value: T) => void;
  readonly label: string;
  /** Awalan id unik; panel memakai panelId(idPrefix, value) dan aria-labelledby={tabId(idPrefix, value)}. */
  readonly idPrefix: string;
}

export const tabId = (prefix: string, value: string): string => `${prefix}-tab-${value}`;
export const panelId = (prefix: string, value: string): string => `${prefix}-panel-${value}`;

/** Pola tab WAI-ARIA: tombol panah, Home, dan End berpindah tab; hanya tab aktif yang masuk urutan Tab. */
export default function SegmentedTabs<T extends string>({ tabs, value, onChange, label, idPrefix }: SegmentedTabsProps<T>) {
  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number): void => {
    const last = tabs.length - 1;
    const targetIndex =
      event.key === "ArrowRight" ? (index === last ? 0 : index + 1)
      : event.key === "ArrowLeft" ? (index === 0 ? last : index - 1)
      : event.key === "Home" ? 0
      : event.key === "End" ? last
      : null;
    const target = targetIndex === null ? undefined : tabs[targetIndex];
    if (target === undefined) return;

    event.preventDefault();
    onChange(target.value);
    document.getElementById(tabId(idPrefix, target.value))?.focus();
  };

  return (
    <div role="tablist" aria-label={label} className="mx-4 mb-2 mt-6 flex gap-2 rounded-2xl border-[3px] border-brutal-black bg-slate-200 p-2 shadow-brutal">
      {tabs.map((tab, index) => {
        const isActive = tab.value === value;

        return (
          <button
            key={tab.value}
            type="button"
            role="tab"
            id={tabId(idPrefix, tab.value)}
            aria-selected={isActive}
            aria-controls={panelId(idPrefix, tab.value)}
            tabIndex={isActive ? 0 : -1}
            onClick={() => onChange(tab.value)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={`flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border-[3px] py-3 text-xs font-black uppercase transition-all duration-100 sm:text-sm ${
              isActive ? "border-brutal-black bg-white text-brutal-black shadow-brutal-sm" : "border-transparent bg-transparent text-slate-500 hover:bg-slate-300"
            }`}
          >
            {tab.icon}
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}