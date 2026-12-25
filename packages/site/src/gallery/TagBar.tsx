import { useCallback, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import type { GalleryIndex } from "@gallery/shared";
import { CheckIcon, Dropdown, FilterIcon, TagChip, formatNumber, useLanguage, useTranslation } from "@gallery/ui";
import { fitTagBar, type FitResult } from "./tag-fit.ts";
import { ALL_VALUE, usePhone } from "./use-phone.ts";

export interface TagBarProps {
  /** `years` and `undatedCount` give the phone menu's "All" its count (AC-8.74). */
  index: Pick<GalleryIndex, "tags"> & Partial<Pick<GalleryIndex, "years" | "undatedCount">>;
  selected: readonly string[];
  onChange: (tags: string[]) => void;
}

/**
 * "All", then the tags in usage order (index.json `tags`, all years) with their counts, filling two
 * lines at every width, and a "More" menu with the rest as the second line's last item. A chosen
 * tag that does not fit takes the place of the last chip(s) until it is cleared (AC-8.69, owner
 * decision of 2026-12-25; featuredTags and featuredLimit no longer apply). One tag is selected at
 * a time, like the year row; choosing the selected tag again clears it. Left and Right move focus
 * between items. A hidden copy of every chip measures their widths. On phones (below 640 px) the
 * row is one menu instead, its button showing the chosen tag or "All" (AC-8.74, owner request of
 * 2026-12-25).
 */
export function TagBar({ index, selected, onChange }: TagBarProps) {
  const { t } = useTranslation();
  const { lang } = useLanguage();
  const ref = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const selectedTag = selected[0];
  // A chosen tag with no public photo still shows, pressed, with count 0 (AC-8.69).
  const tags =
    selectedTag === undefined || index.tags.some((x) => x.name === selectedTag)
      ? index.tags
      : [...index.tags, { name: selectedTag, count: 0 }];
  const tagKeys = tags.map((x) => x.name).join("\n");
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
      selected: selectedTag,
    });
    setFit((prev) => (prev && prev.shown.join("\n") === next.shown.join("\n") && prev.more.join("\n") === next.more.join("\n") ? prev : next));
  }, [tagKeys, selectedTag]);

  useLayoutEffect(() => {
    measure();
    const row = ref.current;
    if (!row || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(row);
    return () => {
      ro.disconnect();
    };
  }, [measure, lang, phone]);

  const byName = new Map(tags.map((x) => [x.name, x]));
  const pick = (names: readonly string[]) => names.map((n) => byName.get(n)).filter((x) => x !== undefined);
  const shown = fit ? pick(fit.shown) : tags;
  const more = fit ? pick(fit.more) : [];

  const toggle = (tag: string) => {
    onChange(selected.includes(tag) ? [] : [tag]);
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
        onChange([]);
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
  const moreMenu = (options: typeof tags) => (
    <Dropdown
      className="ml-auto h-8 shrink-0 rounded-full"
      aria-label={t("gallery.filter.more")}
      label={t("gallery.filter.more")}
      options={options.map((x) => ({ value: x.name, label: `${x.name} (${formatNumber(x.count, lang)})` }))}
      value=""
      onValueChange={toggle}
    />
  );

  if (phone) {
    const current = selectedTag ?? t("gallery.filter.all");
    // "All" counts every public photo; a tag its own photos (AC-8.74).
    const total = index.years ? index.years.reduce((sum, y) => sum + y.count, 0) + (index.undatedCount ?? 0) : undefined;
    const currentCount = selectedTag === undefined ? total : byName.get(selectedTag)?.count;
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
            ...tags.map((x) => ({ value: x.name, label: withCount(x.name, x.count) })),
          ]}
          value={selectedTag ?? ALL_VALUE}
          onValueChange={(v) => {
            onChange(v === ALL_VALUE ? [] : [v]);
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
        className="flex min-w-0 flex-wrap items-center gap-2 py-1"
      >
        {allChip}
        {shown.map(chip)}
        {more.length > 0 ? moreMenu(more) : null}
      </div>
      {/* Every chip at its natural width, out of sight, for the two-line fit. */}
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
          {moreMenu([])}
        </div>
      </div>
    </div>
  );
}
