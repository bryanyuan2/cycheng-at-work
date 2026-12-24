// Virtual-scrolling thumbnail wall: only the rows near the viewport are in the DOM (AC-7.2).
// Rows follow the container width; selection rules live in ../selection.ts.

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { RefObject, SyntheticEvent } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { ThumbnailCard, cn, formatDate, useTranslation } from "@gallery/ui";
import type { Language } from "@gallery/ui";
import type { Photo } from "@gallery/shared";
import { isFiled } from "../filters.ts";
import { gridLayout, rowCount, rowHeight } from "../selection.ts";
import type { ClickModifiers } from "../selection.ts";

const CHECK_MARK = "\u2713";

export interface ThumbWallProps {
  /** Filtered photos in display order. */
  photos: readonly Photo[];
  selected: ReadonlySet<string>;
  /** Photo to keep scrolled into view (Left and Right). */
  current: string | null;
  lang: Language;
  thumbSrc: (photo: Photo) => string;
  onThumbError: (id: string) => void;
  onClickThumb: (id: string, mods: ClickModifiers) => void;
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

export function ThumbWall({ photos, selected, current, lang, thumbSrc, onThumbError, onClickThumb }: ThumbWallProps) {
  const { t } = useTranslation();
  const scrollRef = useRef<HTMLDivElement>(null);
  const width = useElementWidth(scrollRef);
  const layout = gridLayout(width);
  const rows = rowCount(photos.length, layout);

  const virtualizer = useVirtualizer({
    count: rows,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => rowHeight(layout),
    paddingStart: layout.padding,
    paddingEnd: layout.padding,
    overscan: 2,
  });

  useEffect(() => {
    virtualizer.measure();
  }, [virtualizer, layout.cell, layout.columns]);

  const currentIndex = current === null ? -1 : photos.findIndex((p) => p.id === current);
  useEffect(() => {
    if (currentIndex >= 0) virtualizer.scrollToIndex(Math.floor(currentIndex / layout.columns), { align: "auto" });
  }, [virtualizer, currentIndex, layout.columns]);

  const onImgError = (id: string) => (e: SyntheticEvent) => {
    if (e.target instanceof HTMLImageElement) onThumbError(id);
  };

  const items = virtualizer.getVirtualItems();

  if (photos.length === 0) {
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
      aria-rowcount={rows}
      className="relative h-full w-full select-none overflow-y-auto overflow-x-hidden"
    >
      <div className="relative w-full" style={{ height: virtualizer.getTotalSize() }}>
        {items.map((row) => {
          const start = row.index * layout.columns;
          const cells = photos.slice(start, start + layout.columns);
          return (
            <div
              key={row.key}
              role="row"
              aria-rowindex={row.index + 1}
              className="absolute left-0 grid"
              style={{
                top: row.start,
                left: layout.padding,
                gridTemplateColumns: `repeat(${layout.columns}, ${layout.cell}px)`,
                gap: layout.gap,
                height: layout.cell,
              }}
            >
              {cells.map((p) => {
                const isSelected = selected.has(p.id);
                return (
                  <div
                    key={p.id}
                    role="gridcell"
                    aria-selected={isSelected}
                    data-testid="thumb"
                    data-id={p.id}
                    className={cn("relative rounded-md", isSelected && "ring-4 ring-primary ring-offset-2 ring-offset-background")}
                    style={{ width: layout.cell, height: layout.cell }}
                    onClick={(e) => {
                      onClickThumb(p.id, { toggle: e.ctrlKey || e.metaKey, range: e.shiftKey });
                    }}
                    onError={onImgError(p.id)}
                  >
                    <ThumbnailCard
                      src={thumbSrc(p)}
                      alt={p.title || (p.dateSource === "file" ? t("common.dateUnknown") : formatDate(p.takenAt, lang))}
                      width={p.sizes.thumb.width}
                      height={p.sizes.thumb.height}
                      className="h-full w-full [&>button]:h-full [&_img]:h-full [&_img]:w-full [&_img]:object-cover"
                      overlay={
                        <>
                          {isSelected ? (
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-primary text-sm text-primary-foreground"
                            >
                              {CHECK_MARK}
                            </span>
                          ) : null}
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
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
