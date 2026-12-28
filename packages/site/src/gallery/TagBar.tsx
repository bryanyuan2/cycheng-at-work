import { useCallback, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import type { GalleryIndex } from "@gallery/shared";
import { CheckIcon, Dropdown, FilterIcon, TagChip, formatNumber, useLanguage, useTranslation } from "@gallery/ui";
import { fitTagBar, type FitResult } from "./tag-fit.ts";
import { CalendarChevron } from "./PhotoCalendar.tsx";
import { ALL_VALUE, usePhone } from "./use-phone.ts";
import type { TagChoices, TagCount } from "./year-tags.ts";

export interface TagBarProps {
  /** Every tag, for the phone menu; `years` and `undatedCount` give its "All tags" a count (AC-8.74). */
  index: Pick<GalleryIndex, "tags"> & Partial<Pick<GalleryIndex, "years" | "undatedCount">>;
  selected: readonly string[];
  /** The shown year's tags and the others (AC-8.78, AC-8.79). */
  choices: TagChoices;
  /** `outside`: no photo of the shown year has the chosen tag, so the wall needs every year (AC-8.79). */
  onChange: (tags: string[], outside: boolean) => void;
}

/**
 * "All tags", then the shown year's tags with that year's counts on one line, most used first, and
 * a menu with the rest: the shown year's own tags that do not fit, then the tags of other years,
 * which switch the wall to every year (AC-8.69, AC-8.78, AC-8.79, W4.94). A chosen tag that does
 * not fit takes the place of the last chip(s) until it is cleared. One tag is selected at a time;
 * choosing the selected tag again clears it. Left and Right move focus between items. A hidden
 * copy of every chip measures their widths. On phones (below 640 px) one menu with every tag takes
 * the row's place, its button showing the chosen tag or "All tags" (AC-8.74).
 */
export function TagBar({ index, choices, selected, onChange }: TagBarProps) {
  const { t } = useTranslation();
  const { lang } = useLanguage();
  const ref = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const selectedTag = selected[0];
  // A chosen tag the shown year does not have still shows, pressed, with count 0 (AC-8.69), or
  // with no count while that year is not loaded (AC-8.78).
  const tags: readonly { name: string; count: number | undefined }[] =
    selectedTag === undefined || choices.own.some((x) => x.name === selectedTag)
      ? choices.own
      : [...choices.own, { name: selectedTag, count: choices.known ? 0 : undefined }];
  const others = choices.others.filter((x) => x.name !== selectedTag);
  const hasOthers = others.length > 0;
  // The most tags the menu can hold: its button is measured with this number.
  const menuMax = tags.length + others.length;
  const tagKeys = tags.map((x) => x.name).join("\n");
  // Counts change a chip's width too, so another year with the same tags is measured again.
  const countKey = tags.map((x) => String(x.count)).join(" ");
  const [fit, setFit] = useState<FitResult | null>(null);
  const phone = usePhone();

  const measure = useCallback(() => {
    const row = ref.current;
    const box = measureRef.current;
    if (!row || !box) return;
    const widths = new Map(
      [...box.querySelectorAll<HTMLElement>("[data-fit-key]")].map((el) => [el.dataset.fitKey, el.getBoundingClientRect().width]),
    );
    const gap = Number.parseFloat(getComputedStyle(row).columnGap);
    const next = fitTagBar({
      width: row.getBoundingClientRect().width,
      gap: Number.isFinite(gap) ? gap : 8,
      all: widths.get("all") ?? 0,
      chips: tagKeys === "" ? [] : tagKeys.split("\n").map((key) => ({ key, width: widths.get(`tag:${key}`) ?? 0 })),
      more: widths.get("more") ?? 0,
      hasOthers,
      selected: selectedTag,
    });
    setFit((prev) => (prev && prev.shown.join("\n") === next.shown.join("\n") && prev.more.join("\n") === next.more.join("\n") ? prev : next));
  }, [tagKeys, selectedTag, hasOthers]);

  useLayoutEffect(() => {
    measure();
    const row = ref.current;
    if (!row || typeof ResizeObserver === "undefined") return;
    // The observer runs before paint: commit at once, or one frame shows the chips on a second line.
    const ro = new ResizeObserver(() => {
      flushSync(() => {
        measure();
      });
    });
    ro.observe(row);
    return () => {
      ro.disconnect();
    };
  }, [measure, lang, phone, menuMax, countKey]);

  const byName = new Map(tags.map((x) => [x.name, x]));
  const pick = (names: readonly string[]) => names.map((n) => byName.get(n)).filter((x) => x !== undefined);
  const shown = fit ? pick(fit.shown) : tags;
  const more = fit ? pick(fit.more) : [];
  // With a chip besides the chosen one the fit holds, so the row must not wrap while it narrows:
  // Chromium counts a wrapped layout as a shift even when it is refitted before the paint.
  // With none, even "All tags", the chosen chip and the menu may be too wide for one line.
  const oneLine = shown.some((x) => x.name !== selectedTag);

  const isOutside = (tag: string) => choices.others.some((x) => x.name === tag);
  const toggle = (tag: string) => {
    if (selected.includes(tag)) onChange([], false);
    else onChange([tag], isOutside(tag));
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const items = [...(ref.current?.querySelectorAll<HTMLElement>("button") ?? [])];
    const at = items.findIndex((el) => el === document.activeElement);
    if (at < 0) return;
    e.preventDefault();
    const next = items[(at + (e.key === "ArrowRight" ? 1 : items.length - 1)) % items.length];
    next?.focus();
  };

  const allChip = (
    <TagChip
      label={t("gallery.filter.all")}
      selected={selected.length === 0}
      icon={<CheckIcon />}
      onClick={() => {
        onChange([], false);
      }}
    />
  );
  const chip = (x: (typeof tags)[number]) => (
    <TagChip
      key={x.name}
      label={x.name}
      count={x.count}
      selected={selected.includes(x.name)}
      icon={<CheckIcon />}
      onClick={() => {
        toggle(x.name);
      }}
    />
  );
  const menu = [
    ...more.map((x) => ({ value: x.name, label: x.count === undefined ? x.name : `${x.name} (${formatNumber(x.count, lang)})` })),
    ...others.map((x) => ({ value: x.name, label: t("gallery.filter.allYears", { tag: x.name, count: x.count }) })),
  ];
  const moreMenu = (options: typeof menu, count: number) => (
    <Dropdown
      className="h-8 shrink-0 gap-1.5 rounded-full border-transparent px-2 whitespace-nowrap text-primary"
      label={
        <>
          {t("gallery.filter.others", { count })}
          <CalendarChevron />
        </>
      }
      options={options}
      value=""
      onValueChange={toggle}
    />
  );

  if (phone) {
    // Every tag over all years; a chosen tag with no public photo comes last with count 0.
    const allTags: readonly TagCount[] =
      selectedTag === undefined || index.tags.some((x) => x.name === selectedTag) ? index.tags : [...index.tags, { name: selectedTag, count: 0 }];
    const current = selectedTag ?? t("gallery.filter.all");
    // "All" counts every public photo; a tag its own photos (AC-8.74).
    const total = index.years ? index.years.reduce((sum, y) => sum + y.count, 0) + (index.undatedCount ?? 0) : undefined;
    const currentCount = selectedTag === undefined ? total : allTags.find((x) => x.name === selectedTag)?.count;
    const withCount = (label: string, count: number | undefined) =>
      count === undefined ? label : `${label} (${formatNumber(count, lang)})`;
    return (
      <div role="toolbar" aria-label={t("gallery.filter.label")} data-testid="tag-bar" className="flex min-w-0 flex-1 items-center py-1">
        <Dropdown
          className="h-8 max-w-full rounded-full"
          aria-label={t("gallery.filter.current", { tag: current })}
          label={
            <>
              <FilterIcon className="shrink-0" />
              <span className="truncate">{current}</span>
              {currentCount === undefined ? null : <span className="shrink-0 opacity-80">{formatNumber(currentCount, lang)}</span>}
            </>
          }
          options={[
            { value: ALL_VALUE, label: withCount(t("gallery.filter.all"), total) },
            ...allTags.map((x) => ({ value: x.name, label: withCount(x.name, x.count) })),
          ]}
          value={selectedTag ?? ALL_VALUE}
          onValueChange={(v) => {
            if (v === ALL_VALUE) onChange([], false);
            else onChange([v], isOutside(v));
          }}
        />
      </div>
    );
  }

  return (
    <div className="relative min-w-0 flex-1">
      <div
        ref={ref}
        role="toolbar"
        aria-label={t("gallery.filter.label")}
        data-testid="tag-bar"
        onKeyDown={onKeyDown}
        className={`flex min-w-0 items-center gap-2 py-1 ${oneLine ? "flex-nowrap" : "flex-wrap"}`}
      >
        {allChip}
        {shown.map(chip)}
        {menu.length > 0 ? moreMenu(menu, menu.length) : null}
      </div>
      {/* Every chip at its natural width, out of sight, for the one-line fit; the menu with its largest number. */}
      <div
        ref={measureRef}
        aria-hidden="true"
        inert
        data-testid="tag-bar-measure"
        className="pointer-events-none invisible absolute inset-x-0 top-0 flex h-0 flex-wrap gap-2 overflow-hidden"
      >
        <div data-fit-key="all" className="inline-flex">
          {allChip}
        </div>
        {tags.map((x) => (
          <div key={x.name} data-fit-key={`tag:${x.name}`} className="inline-flex">
            {chip(x)}
          </div>
        ))}
        <div data-fit-key="more" className="inline-flex">
          {moreMenu([], menuMax)}
        </div>
      </div>
    </div>
  );
}
