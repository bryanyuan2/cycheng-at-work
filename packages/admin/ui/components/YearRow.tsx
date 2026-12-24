// The year row under the common tags row: "All years", one chip per dated year (newest first),
// "Unknown year" for photos without an EXIF date, then the Unfiled and Filed chips (W4.92) and the
// Hidden toggle. Counts come from all photos and do not change with the other filters. Left and
// Right move focus between chips.

import { useRef } from "react";
import type { KeyboardEvent } from "react";
import { CheckIcon, TagChip, useTranslation } from "@gallery/ui";
import type { Filing, FilingCounts, Filters, YearCounts } from "../filters.ts";

export interface YearRowProps {
  filters: Filters;
  counts: YearCounts;
  filing: FilingCounts;
  onChange: (filters: Filters) => void;
}

export function YearRow({ filters, counts, filing, onChange }: YearRowProps) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const pick = (year: Filters["year"]) => {
    onChange({ ...filters, year: filters.year === year ? null : year });
  };
  const pickFiling = (value: Filing) => {
    onChange({ ...filters, filing: filters.filing === value ? null : value });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const items = [...(ref.current?.querySelectorAll<HTMLElement>("button") ?? [])];
    const at = items.findIndex((el) => el === document.activeElement);
    if (at < 0) return;
    e.preventDefault();
    const next = items[(at + (e.key === "ArrowRight" ? 1 : items.length - 1)) % items.length];
    next?.focus();
    next?.scrollIntoView({ block: "nearest", inline: "nearest" });
  };

  return (
    <div
      ref={ref}
      role="toolbar"
      aria-label={t("admin.years.label")}
      data-year-row=""
      onKeyDown={onKeyDown}
      className="flex min-w-0 items-center gap-2 overflow-x-scroll py-1 [scrollbar-width:thin]"
    >
      <TagChip
        label={t("admin.years.all")}
        selected={filters.year === null}
        icon={<CheckIcon />}
        onClick={() => {
          onChange({ ...filters, year: null });
        }}
      />
      {counts.years.map(({ year, count }) => (
        <TagChip
          key={year}
          label={String(year)}
          count={count}
          selected={filters.year === year}
          icon={<CheckIcon />}
          onClick={() => {
            pick(year);
          }}
        />
      ))}
      {counts.unknown > 0 ? (
        <TagChip
          label={t("admin.years.unknown")}
          count={counts.unknown}
          selected={filters.year === "unknown"}
          icon={<CheckIcon />}
          onClick={() => {
            pick("unknown");
          }}
        />
      ) : null}
      <TagChip
        label={t("admin.filing.unfiled")}
        count={filing.unfiled}
        selected={filters.filing === "unfiled"}
        icon={<CheckIcon />}
        onClick={() => {
          pickFiling("unfiled");
        }}
      />
      <TagChip
        label={t("admin.filing.filed")}
        count={filing.filed}
        selected={filters.filing === "filed"}
        icon={<CheckIcon />}
        onClick={() => {
          pickFiling("filed");
        }}
      />
      <TagChip
        label={t("admin.filter.hidden")}
        selected={filters.hidden}
        icon={<CheckIcon />}
        onClick={() => {
          onChange({ ...filters, hidden: !filters.hidden });
        }}
      />
    </div>
  );
}
