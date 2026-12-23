import { useRef, type KeyboardEvent } from "react";
import type { GalleryIndex } from "@gallery/shared";
import { CheckIcon, TagChip, useTranslation } from "@gallery/ui";
import { UNKNOWN_YEAR, type YearFilter } from "./filters.ts";
import { yearChoices } from "./loading.ts";

export interface YearBarProps {
  index: Pick<GalleryIndex, "years"> & Partial<Pick<GalleryIndex, "undatedYears">>;
  selected: YearFilter | undefined;
  onChange: (year: YearFilter | undefined) => void;
}

/**
 * The year row under the tag bar (AC-8.52): "All years", one chip per year with dated public
 * photos (newest first) and "Unknown year" for photos without an EXIF date. Counts come from
 * index.json only. Single selection; choosing the selected chip again clears it. Left and
 * Right move focus between chips, like the tag bar.
 */
export function YearBar({ index, selected, onChange }: YearBarProps) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const { years, unknown } = yearChoices(index);

  const toggle = (year: YearFilter) => {
    onChange(selected === year ? undefined : year);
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
      aria-label={t("gallery.years.label")}
      data-testid="year-bar"
      onKeyDown={onKeyDown}
      className="flex min-w-0 flex-1 flex-nowrap items-center gap-2 overflow-x-auto py-1 [scrollbar-width:thin]"
    >
      <TagChip
        label={t("gallery.years.all")}
        selected={selected === undefined}
        icon={<CheckIcon />}
        onClick={() => {
          onChange(undefined);
        }}
      />
      {years.map(({ year, count }) => (
        <TagChip
          key={year}
          label={String(year)}
          count={count}
          selected={selected === year}
          icon={<CheckIcon />}
          onClick={() => {
            toggle(year);
          }}
        />
      ))}
      {unknown > 0 ? (
        <TagChip
          label={t("gallery.years.unknown")}
          count={unknown}
          selected={selected === UNKNOWN_YEAR}
          icon={<CheckIcon />}
          onClick={() => {
            toggle(UNKNOWN_YEAR);
          }}
        />
      ) : null}
    </div>
  );
}
