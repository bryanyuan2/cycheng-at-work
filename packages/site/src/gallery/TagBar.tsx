import { useCallback, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { CheckIcon, cn, Dropdown, TagChip, formatNumber, useLanguage, useTranslation } from "@gallery/ui";
import { fitTagBar, type FitResult } from "./tag-fit.ts";
import { CalendarChevron } from "./PhotoCalendar.tsx";
import { usePhone } from "./use-phone.ts";
import type { TagChoices } from "./year-tags.ts";

export interface TagBarProps {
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
 * copy of every chip measures their widths. On phones (below 640 px) nothing is measured: the line
 * scrolls sideways with every tag of the shown year on it (AC-8.74).
 */
export function TagBar({ choices, selected, onChange }: TagBarProps) {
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
    const ro = new ResizeObserver(measure);
    ro.observe(row);
    return () => {
      ro.disconnect();
    };
  }, [measure, lang, phone, menuMax, countKey]);

  // On phones the chosen chip may be off the screen's edge: center it by moving only the line.
  useLayoutEffect(() => {
    const row = ref.current;
    const chosen = phone ? row?.querySelector<HTMLElement>('[aria-pressed="true"]') : null;
    if (!row || !chosen) return;
    const r = row.getBoundingClientRect();
    const c = chosen.getBoundingClientRect();
    row.scrollLeft += c.left + c.width / 2 - (r.left + r.width / 2);
  }, [phone, selectedTag, tagKeys]);

  const byName = new Map(tags.map((x) => [x.name, x]));
  const pick = (names: readonly string[]) => names.map((n) => byName.get(n)).filter((x) => x !== undefined);
  const shown = fit ? pick(fit.shown) : tags;
  const more = fit && !phone ? pick(fit.more) : [];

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

  const size = phone ? "h-11" : undefined;
  const allChip = (
    <TagChip
      label={t("gallery.filter.all")}
      className={size}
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
      className={size}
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
      className={cn("h-8 shrink-0 gap-1.5 rounded-full border-transparent px-2 whitespace-nowrap text-primary", size)}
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
    // Every tag of the shown year is within a swipe, so the menu holds only the others (AC-8.74).
    return (
      <div
        ref={ref}
        role="toolbar"
        aria-label={t("gallery.filter.label")}
        data-testid="tag-bar"
        onKeyDown={onKeyDown}
        className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto py-1 pr-4 pl-1 [scrollbar-width:none]"
      >
        {allChip}
        {tags.map(chip)}
        {others.length > 0 ? moreMenu(menu, others.length) : null}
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
        className="flex min-w-0 flex-wrap items-center gap-2 py-1"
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
