import { useRef, type KeyboardEvent } from "react";
import type { GalleryIndex } from "@gallery/shared";
import { CheckIcon, Dropdown, formatDate, formatNumber, TagChip, useLanguage, useTranslation } from "@gallery/ui";
import { UNKNOWN_YEAR, type YearFilter } from "./filters.ts";
import { yearChoicesWith } from "./loading.ts";
import { ALL_VALUE, usePhone } from "./use-phone.ts";

/**
 * The year row's own chip colors, kept apart from the tag bar (owner request): light grey
 * chips, and a near-black selected chip with white text (inverted in the dark theme). Theme
 * tokens only; passed through TagChip's className, which wins over its defaults (tailwind-merge).
 */
export const YEAR_CHIP_CLASS = {
  idle: "border-transparent bg-muted text-foreground hover:bg-muted/70",
  selected: "border-foreground bg-foreground text-background hover:bg-foreground",
} as const;

const chipClass = (selected: boolean) => (selected ? YEAR_CHIP_CLASS.selected : YEAR_CHIP_CLASS.idle);

export interface YearBarProps {
  index: Pick<GalleryIndex, "years"> & Partial<Pick<GalleryIndex, "undatedCount">>;
  selected: YearFilter | undefined;
  onChange: (year: YearFilter | undefined) => void;
  /** The day chosen in the photo calendar (W4.8), shown as a pressed chip after the year chips. */
  date?: string | undefined;
  /** Removes the day filter, keeping the year. */
  onClearDate?: () => void;
}

/**
 * The year row under the tag bar (AC-8.52): "All years", one chip per year with dated public
 * photos (newest first) and "Unknown year" for photos without an EXIF date. Counts come from
 * index.json only. Single selection; choosing the selected chip again clears it. Left and
 * Right move focus between chips, like the tag bar. A chosen year without dated photos shows
 * as a pressed chip with count 0 until it is cleared. A chosen day (AC-8.58) shows as a pressed
 * chip after the year chips; choosing it removes the day and keeps the year. On phones (below
 * 640 px) the row is one menu instead, its button showing the day, the year or "All years" with
 * the count (AC-8.75, owner request of 2026-12-25).
 */
export function YearBar({ index, selected, onChange, date, onClearDate }: YearBarProps) {
  const { t } = useTranslation();
  const { lang } = useLanguage();
  const ref = useRef<HTMLDivElement>(null);
  const { years, unknown } = yearChoicesWith(index, selected);
  const phone = usePhone();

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

  if (phone) {
    const total = years.reduce((sum, y) => sum + y.count, 0) + unknown;
    const withCount = (label: string, count: number) => `${label} (${formatNumber(count, lang)})`;
    const options = [
      { value: ALL_VALUE, label: withCount(t("gallery.years.all"), total), text: t("gallery.years.all"), count: total },
      ...years.map(({ year, count }) => ({ value: String(year), label: withCount(String(year), count), text: String(year), count })),
      ...(unknown > 0
        ? [{ value: UNKNOWN_YEAR, label: withCount(t("gallery.years.unknown"), unknown), text: t("gallery.years.unknown"), count: unknown }]
        : []),
    ];
    const value = selected === undefined ? ALL_VALUE : String(selected);
    const chosen = options.find((o) => o.value === value);
    // A chosen day shows on the button in place of its year, with no count (AC-8.75).
    const current = date !== undefined ? formatDate(date, lang) : (chosen?.text ?? t("gallery.years.all"));
    return (
      <div role="toolbar" aria-label={t("gallery.years.label")} data-testid="year-bar" className="flex shrink-0 items-center py-1">
        <Dropdown
          className="h-8 rounded-full"
          aria-label={t("gallery.years.current", { year: current })}
          label={
            <>
              <span className="whitespace-nowrap">{current}</span>
              {date === undefined && chosen ? <span className="opacity-80">{formatNumber(chosen.count, lang)}</span> : null}
            </>
          }
          options={options.map(({ value: v, label }) => ({ value: v, label }))}
          value={value}
          onValueChange={(v) => {
            if (v === value) {
              // The checked item again: only a chosen day goes (AC-8.75).
              if (date !== undefined) onClearDate?.();
              return;
            }
            onChange(v === ALL_VALUE ? undefined : v === UNKNOWN_YEAR ? UNKNOWN_YEAR : Number(v));
          }}
        />
      </div>
    );
  }

  return (
    <div
      ref={ref}
      role="toolbar"
      aria-label={t("gallery.years.label")}
      data-testid="year-bar"
      onKeyDown={onKeyDown}
      className="flex min-w-0 flex-1 flex-nowrap items-center gap-2 overflow-x-scroll py-1 [scrollbar-width:thin]"
    >
      <TagChip
        label={t("gallery.years.all")}
        selected={selected === undefined}
        className={chipClass(selected === undefined)}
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
          className={chipClass(selected === year)}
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
          className={chipClass(selected === UNKNOWN_YEAR)}
          icon={<CheckIcon />}
          onClick={() => {
            toggle(UNKNOWN_YEAR);
          }}
        />
      ) : null}
      {date !== undefined ? (
        <TagChip
          label={formatDate(date, lang)}
          title={t("gallery.calendar.date")}
          selected
          className={chipClass(true)}
          icon={<CheckIcon />}
          onClick={onClearDate}
        />
      ) : null}
    </div>
  );
}
