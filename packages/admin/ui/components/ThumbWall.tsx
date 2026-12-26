// Virtual-scrolling thumbnail wall grouped by day (W4.93, AC-7.25): only the rows near the viewport are
// in the DOM (AC-7.2). Rows follow the container width; grouping and packing live in ../days.ts,
// selection rules in ../selection.ts.

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { RefObject, SyntheticEvent } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Button, CheckIcon, ThumbnailCard, cn, formatDate, useTranslation } from "@gallery/ui";
import type { Language } from "@gallery/ui";
import type { Photo } from "@gallery/shared";
import { UNDATED, wallRows, weekdayOf } from "../days.ts";
import type { DayGroup } from "../days.ts";
import { isFiled } from "../filters.ts";
import { HEADING_HEIGHT, gridLayout, rowHeight } from "../selection.ts";
import type { ClickModifiers } from "../selection.ts";

export interface ThumbWallProps {
  /** Filtered photos by day, in display order. */
  groups: readonly DayGroup[];
  selected: ReadonlySet<string>;
  /** Photo to keep scrolled into view (Left and Right). */
  current: string | null;
  lang: Language;
  thumbSrc: (photo: Photo) => string;
  onThumbError: (id: string) => void;
  onClickThumb: (id: string, mods: ClickModifiers) => void;
  /** Selects (or clears) every given photo, leaving the rest of the selection as it is. */
  onSelectIds: (ids: readonly string[], on: boolean) => void;
}

function useElementWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth || el.offsetWidth);
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      setWidth(el.clientWidth || el.offsetWidth);
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
    };
  }, [ref]);
  return width;
}

export function ThumbWall({ groups, selected, current, lang, thumbSrc, onThumbError, onClickThumb, onSelectIds }: ThumbWallProps) {
  const { t } = useTranslation();
  const scrollRef = useRef<HTMLDivElement>(null);
  const width = useElementWidth(scrollRef);
  const layout = gridLayout(width);
  const rows = useMemo(() => wallRows(groups, layout.columns), [groups, layout.columns]);
  const rowOfPhoto = useMemo(
    () => new Map(rows.flatMap((row, i) => row.segments.flatMap((s) => s.photos.map((p) => [p.id, i] as const)))),
    [rows],
  );

  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: (i) => rowHeight(layout, rows[i]?.heading === true),
    paddingStart: layout.padding,
    paddingEnd: layout.padding,
    overscan: 2,
  });

  useEffect(() => {
    virtualizer.measure();
  }, [virtualizer, layout.cell, rows]);

  const currentRow = current === null ? undefined : rowOfPhoto.get(current);
  useEffect(() => {
    if (currentRow !== undefined) virtualizer.scrollToIndex(currentRow, { align: "auto" });
  }, [virtualizer, currentRow, current]);

  const onImgError = (id: string) => (e: SyntheticEvent) => {
    if (e.target instanceof HTMLImageElement) onThumbError(id);
  };

  const items = virtualizer.getVirtualItems();

  if (groups.length === 0) {
    return (
      <div ref={scrollRef} data-virtual-scroll="" className="flex h-full items-center justify-center p-6 text-sm text-muted-foreground">
        {t("admin.wall.empty")}
      </div>
    );
  }

  return (
    <div
      ref={scrollRef}
      data-virtual-scroll=""
      role="grid"
      aria-label={t("admin.wall.label")}
      aria-multiselectable="true"
      aria-rowcount={rows.length}
      className="relative h-full w-full select-none overflow-y-auto overflow-x-hidden"
    >
      <div className="relative w-full" style={{ height: virtualizer.getTotalSize() }}>
        {items.map((item) => {
          const row = rows[item.index];
          if (!row) return null;
          const top = row.heading ? HEADING_HEIGHT : 0;
          return (
            <div
              key={item.key}
              role="row"
              aria-rowindex={item.index + 1}
              className="absolute grid"
              style={{
                top: item.start,
                left: layout.padding,
                gridTemplateColumns: `repeat(${layout.columns}, ${layout.cell}px)`,
                gridTemplateRows: row.heading ? `${top}px ${layout.cell}px` : `${layout.cell}px`,
                columnGap: layout.gap,
              }}
            >
              {row.heading
                ? row.segments.map((s) => (
                    <DayHeading
                      key={s.group.day}
                      group={s.group}
                      column={s.column}
                      span={s.photos.length === s.group.photos.length ? s.photos.length : layout.columns}
                      lang={lang}
                      allSelected={s.group.photos.every((p) => selected.has(p.id))}
                      onSelectIds={onSelectIds}
                    />
                  ))
                : null}
              {row.segments.flatMap((s) => s.photos).map((p, column) => (
                <Thumb
                  key={p.id}
                  photo={p}
                  cell={layout.cell}
                  gridRow={row.heading ? 2 : 1}
                  gridColumn={column + 1}
                  isSelected={selected.has(p.id)}
                  selecting={selected.size > 0}
                  lang={lang}
                  src={thumbSrc(p)}
                  onError={onImgError(p.id)}
                  onClickThumb={onClickThumb}
                />
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface DayHeadingProps {
  group: DayGroup;
  column: number;
  /** Columns the heading may use: those of its photos, or the whole row for a longer group. */
  span: number;
  lang: Language;
  allSelected: boolean;
  onSelectIds: ThumbWallProps["onSelectIds"];
}

function DayHeading({ group, column, span, lang, allSelected, onSelectIds }: DayHeadingProps) {
  const { t } = useTranslation();
  const count = group.photos.length;
  const date =
    group.day === UNDATED
      ? t("admin.years.unknown")
      : t("admin.wall.dayHeading", { date: formatDate(group.day, lang), weekday: weekdayOf(group.day, lang) });
  return (
    <div
      role="rowheader"
      data-day={group.day}
      className="flex min-w-0 items-center gap-2"
      style={{ gridRow: 1, gridColumn: `${column + 1} / span ${span}` }}
    >
      <h2 className="min-w-0 truncate text-sm font-semibold" title={date}>
        {date}
      </h2>
      {count > 1 ? (
        <>
          <span className="shrink-0 text-xs text-muted-foreground">{t("admin.wall.count", { count })}</span>
          <Button
            size="sm"
            variant="outline"
            className="ml-auto h-7 shrink-0 px-2 text-xs"
            onClick={() => {
              onSelectIds(group.photos.map((p) => p.id), !allSelected);
            }}
          >
            {allSelected ? t("admin.wall.clearDay") : t("admin.wall.selectDay")}
          </Button>
        </>
      ) : null}
    </div>
  );
}

interface ThumbProps {
  photo: Photo;
  cell: number;
  /** Set explicitly: automatic placement would fill the free room beside the headings. */
  gridRow: number;
  gridColumn: number;
  isSelected: boolean;
  /** Some photo is selected: every selection button is shown, not only the hovered one. */
  selecting: boolean;
  lang: Language;
  src: string;
  onError: (e: SyntheticEvent) => void;
  onClickThumb: ThumbWallProps["onClickThumb"];
}

function Thumb({ photo: p, cell, gridRow, gridColumn, isSelected, selecting, lang, src, onError, onClickThumb }: ThumbProps) {
  const { t } = useTranslation();
  return (
    <div
      role="gridcell"
      aria-selected={isSelected}
      data-testid="thumb"
      data-id={p.id}
      className={cn("group/thumb relative rounded-md", isSelected && "ring-4 ring-primary ring-offset-2 ring-offset-background")}
      style={{ width: cell, height: cell, gridRow, gridColumn }}
      onClick={(e) => {
        onClickThumb(p.id, { toggle: e.ctrlKey || e.metaKey, range: e.shiftKey });
      }}
      onError={onError}
    >
      <ThumbnailCard
        src={src}
        loading="eager" // only rows near the viewport are in the DOM, so nothing is left to defer
        alt={p.title || (p.dateSource === "file" ? t("common.dateUnknown") : formatDate(p.takenAt, lang))}
        width={p.sizes.thumb.width}
        height={p.sizes.thumb.height}
        className="h-full w-full [&>button]:h-full [&_img]:h-full [&_img]:w-full [&_img]:object-cover"
        overlay={
          <>
            {/* A shortcut for the mouse and touch; with the keyboard, Ctrl or Cmd with Enter on the
                thumbnail does the same, so it adds no tab stop. */}
            <span className="absolute left-1 top-1">
              <Button
                size="icon"
                variant={isSelected ? "default" : "outline"}
                tabIndex={-1}
                data-select-photo=""
                aria-label={isSelected ? t("admin.wall.deselectPhoto") : t("admin.wall.selectPhoto")}
                className={cn(
                  "h-7 w-7 [&_svg]:size-4",
                  !isSelected &&
                    "bg-background/80 text-transparent hover:text-foreground focus-visible:opacity-100 group-hover/thumb:opacity-100 [@media(hover:none)]:opacity-100",
                  !isSelected && !selecting && "opacity-0",
                )}
                onClick={(e) => {
                  e.stopPropagation();
                  onClickThumb(p.id, { toggle: true, range: e.shiftKey });
                }}
              >
                <CheckIcon />
              </Button>
            </span>
            {isFiled(p) ? null : (
              <span
                data-unfiled-badge=""
                className="pointer-events-none absolute bottom-1 left-1 max-w-[calc(100%-0.5rem)] truncate rounded bg-background/85 px-1.5 py-0.5 text-xs leading-tight text-foreground shadow-sm"
              >
                {t("admin.filing.unfiled")}
              </span>
            )}
          </>
        }
      />
    </div>
  );
}
