// Virtual-scrolling thumbnail wall: only the rows near the viewport are in the DOM (AC-7.2).
// Rows follow the container width; selection rules live in ../selection.ts.

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { MouseEvent as ReactMouseEvent, RefObject, SyntheticEvent } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { ThumbnailCard, cn, formatDate, useTranslation } from "@gallery/ui";
import type { Language } from "@gallery/ui";
import type { Photo } from "@gallery/shared";
import { cellsInBox, gridLayout, rowCount, rowHeight } from "../selection.ts";
import type { Box, ClickModifiers } from "../selection.ts";

const CHECK_MARK = "\u2713";
/** Pointer travel (px) before a press becomes a box drag instead of a click. */
const DRAG_THRESHOLD = 4;

export interface ThumbWallProps {
  /** Filtered photos in display order. */
  photos: readonly Photo[];
  selected: ReadonlySet<string>;
  /** Photo to keep scrolled into view (Left and Right). */
  current: string | null;
  lang: Language;
  thumbSrc: (id: string) => string;
  onThumbError: (id: string) => void;
  onClickThumb: (id: string, mods: ClickModifiers) => void;
  onBoxSelect: (ids: string[], additive: boolean) => void;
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

export function ThumbWall({ photos, selected, current, lang, thumbSrc, onThumbError, onClickThumb, onBoxSelect }: ThumbWallProps) {
  const { t } = useTranslation();
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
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

  // ---- Box selection ----
  const [box, setBox] = useState<Box | null>(null);
  const suppressClick = useRef(false);

  const pointIn = useCallback((e: { clientX: number; clientY: number }) => {
    const rect = contentRef.current?.getBoundingClientRect();
    return { x: e.clientX - (rect?.left ?? 0), y: e.clientY - (rect?.top ?? 0) };
  }, []);

  const onMouseDown = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const start = pointIn(e);
    const additive = e.ctrlKey || e.metaKey;
    let dragging = false;
    let last: Box = { x1: start.x, y1: start.y, x2: start.x, y2: start.y };
    const move = (ev: MouseEvent) => {
      const p = pointIn(ev);
      last = { x1: start.x, y1: start.y, x2: p.x, y2: p.y };
      if (!dragging && Math.hypot(p.x - start.x, p.y - start.y) >= DRAG_THRESHOLD) dragging = true;
      if (dragging) setBox(last);
    };
    const up = () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
      setBox(null);
      if (!dragging) return;
      suppressClick.current = true;
      const ids = cellsInBox(last, photos.length, layout).map((i) => photos[i]?.id).filter((id): id is string => id !== undefined);
      onBoxSelect(ids, additive);
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  };

  const onClickCapture = (e: ReactMouseEvent) => {
    if (suppressClick.current) {
      suppressClick.current = false;
      e.stopPropagation();
      e.preventDefault();
    }
  };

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
      <div
        ref={contentRef}
        className="relative w-full"
        style={{ height: virtualizer.getTotalSize() }}
        onMouseDown={onMouseDown}
        onClickCapture={onClickCapture}
      >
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
                      src={thumbSrc(p.id)}
                      alt={p.title || formatDate(p.takenAt, lang)}
                      width={p.sizes.thumb.width}
                      height={p.sizes.thumb.height}
                      className="h-full w-full [&>button]:h-full [&_img]:h-full [&_img]:w-full [&_img]:object-cover"
                      overlay={
                        isSelected ? (
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-primary text-sm text-primary-foreground"
                          >
                            {CHECK_MARK}
                          </span>
                        ) : null
                      }
                    />
                  </div>
                );
              })}
            </div>
          );
        })}
        {box ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute border border-primary bg-primary/20"
            style={{
              left: Math.min(box.x1, box.x2),
              top: Math.min(box.y1, box.y2),
              width: Math.abs(box.x2 - box.x1),
              height: Math.abs(box.y2 - box.y1),
            }}
          />
        ) : null}
      </div>
    </div>
  );
}
