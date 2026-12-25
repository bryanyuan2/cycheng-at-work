import { useCallback, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import type { GalleryIndex } from "@gallery/shared";
import { CheckIcon, Dropdown, formatDate, formatNumber, TagChip, useLanguage, useTranslation } from "@gallery/ui";
import { UNKNOWN_YEAR, type YearFilter } from "./filters.ts";
import { yearChoicesWith } from "./loading.ts";
import { fitYearRow, type FitResult } from "./year-fit.ts";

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
 * chip after the year chips; choosing it removes the day and keeps the year. The row fills two
 * lines at every width; the chips that do not fit go into a "More" menu at its end, and a chosen
 * year that does not fit takes the place of the last chip(s) (AC-8.67, owner decision of
 * 2026-12-25). A hidden copy of every chip measures their widths.
 */
export function YearBar({ index, selected, onChange, date, onClearDate }: YearBarProps) {
  const { t } = useTranslation();
  const { lang } = useLanguage();
  const ref = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const { years, unknown } = yearChoicesWith(index, selected);
  const items: { key: string; year: YearFilter; label: string; count: number }[] = [
    ...years.map(({ year, count }) => ({ key: String(year), year: year, label: String(year), count })),
    ...(unknown > 0 ? [{ key: UNKNOWN_YEAR, year: UNKNOWN_YEAR as YearFilter, label: t("gallery.years.unknown"), count: unknown }] : []),
  ];
  const itemKeys = items.map((i) => i.key).join(",");
  const selectedKey = selected === undefined ? undefined : String(selected);
  const [fit, setFit] = useState<FitResult | null>(null);

  const measure = useCallback(() => {
    const row = ref.current;
    const box = measureRef.current;
    if (!row || !box) return;
    const widthOf = (key: string) => box.querySelector(`[data-fit-key="${key}"]`)?.getBoundingClientRect().width ?? 0;
    const gap = Number.parseFloat(getComputedStyle(row).columnGap);
    const next = fitYearRow({
      width: row.getBoundingClientRect().width,
      gap: Number.isFinite(gap) ? gap : 8,
      all: widthOf("all"),
      chips: itemKeys === "" ? [] : itemKeys.split(",").map((key) => ({ key, width: widthOf(key) })),
      date: date === undefined ? undefined : widthOf("date"),
      more: widthOf("more"),
      selected: selectedKey,
    });
    setFit((prev) => (prev && prev.shown.join() === next.shown.join() && prev.more.join() === next.more.join() ? prev : next));
  }, [itemKeys, date, selectedKey]);

  useLayoutEffect(() => {
    measure();
    const row = ref.current;
    if (!row || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(row);
    return () => {
      ro.disconnect();
    };
  }, [measure, lang]);

  const moreItems = fit ? fit.more.map((key) => items.find((i) => i.key === key)).filter((i) => i !== undefined) : [];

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

  const chip = (i: (typeof items)[number]) => (
    <TagChip
      key={i.key}
      label={i.label}
      count={i.count}
      selected={selected === i.year}
      className={chipClass(selected === i.year)}
      icon={<CheckIcon />}
      onClick={() => {
        toggle(i.year);
      }}
    />
  );
  const dateChip =
    date !== undefined ? (
      <TagChip
        label={formatDate(date, lang)}
        title={t("gallery.calendar.date")}
        selected
        className={chipClass(true)}
        icon={<CheckIcon />}
        onClick={onClearDate}
      />
    ) : null;
  const allChip = (
    <TagChip
      label={t("gallery.years.all")}
      selected={selected === undefined}
      className={chipClass(selected === undefined)}
      icon={<CheckIcon />}
      onClick={() => {
        onChange(undefined);
      }}
    />
  );
  const moreMenu = (options: typeof items) => (
    <Dropdown
      className="ml-auto h-8 shrink-0 rounded-full"
      aria-label={t("gallery.years.more")}
      label={t("gallery.years.more")}
      options={options.map((i) => ({ value: i.key, label: `${i.label} (${formatNumber(i.count, lang)})` }))}
      value=""
      onValueChange={(key) => {
        const item = items.find((i) => i.key === key);
        if (item) toggle(item.year);
      }}
    />
  );

  return (
    <div className="relative min-w-0 flex-1">
      <div
        ref={ref}
        role="toolbar"
        aria-label={t("gallery.years.label")}
        data-testid="year-bar"
        onKeyDown={onKeyDown}
        className="flex min-w-0 flex-wrap items-center gap-2 py-1"
      >
        {allChip}
        {(fit ? fit.shown.map((key) => items.find((i) => i.key === key)).filter((i) => i !== undefined) : items).map(chip)}
        {dateChip}
        {moreItems.length > 0 ? moreMenu(moreItems) : null}
      </div>
      {/* Every chip at its natural width, out of sight, for the two-line fit. */}
      <div
        ref={measureRef}
        aria-hidden="true"
        inert
        data-testid="year-bar-measure"
        className="pointer-events-none invisible absolute inset-x-0 top-0 flex h-0 flex-wrap gap-2 overflow-hidden"
      >
        <div data-fit-key="all" className="inline-flex">{allChip}</div>
        {items.map((i) => (
          <div key={i.key} data-fit-key={i.key} className="inline-flex">
            {chip(i)}
          </div>
        ))}
        {dateChip ? <div data-fit-key="date" className="inline-flex">{dateChip}</div> : null}
        <div data-fit-key="more" className="inline-flex">{moreMenu([])}</div>
      </div>
    </div>
  );
}
