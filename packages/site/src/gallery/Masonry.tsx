import { useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type RefObject } from "react";
import { useHref } from "react-router";
import type { Photo } from "@gallery/shared";
import { ThumbnailCard, formatDate, useLanguage, useTranslation } from "@gallery/ui";
import { imageUrl } from "../env.ts";
import { columnsForWidth, layoutMasonry, wallImageSize } from "./masonry.ts";

const GAP = 12;

/** Where the photo area is relative to the viewport: how far it has scrolled past the top, and the viewport height. */
interface Viewport {
  /** Container y at the viewport's top edge (negative while the container starts lower). */
  offset: number;
  height: number;
}

function useWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      setWidth(el.clientWidth || window.innerWidth);
    };
    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => {
        window.removeEventListener("resize", measure);
      };
    }
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => {
      ro.disconnect();
    };
  }, [ref]);
  return width;
}

/** The container's position against the viewport; null until first measured (nothing is requested before). */
function useViewport(ref: RefObject<HTMLElement | null>): Viewport | null {
  const [viewport, setViewport] = useState<Viewport | null>(null);
  useLayoutEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const el = ref.current;
      if (!el) return;
      const offset = -el.getBoundingClientRect().top;
      const height = window.innerHeight;
      setViewport((prev) => (prev?.offset === offset && prev.height === height ? prev : { offset, height }));
    };
    const schedule = () => {
      if (frame === 0) frame = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (frame !== 0) window.cancelAnimationFrame(frame);
    };
  }, [ref]);
  return viewport;
}

/**
 * Thumbnails requested (FR-8.1, AC-8.36): photos intersecting the photo area from its scrolled
 * position Y = max(0, offset) down to Y plus two viewport heights, which covers the visible part
 * and one viewport height below it. The same rule holds for any number of photos.
 */
export function requestRange(viewport: Viewport): [number, number] {
  const from = Math.max(0, viewport.offset);
  return [from, from + viewport.height * 2];
}

/** Photo boxes kept in the DOM: one viewport height above the visible part, and at least the request range below. */
export function mountRange(viewport: Viewport): [number, number] {
  return [viewport.offset - viewport.height, requestRange(viewport)[1]];
}

function intersects(top: number, height: number, [from, to]: [number, number]): boolean {
  return top + height >= from && top <= to;
}

function Thumb({ photo, size, requested, onOpen }: { photo: Photo; size: "thumb" | "medium"; requested: boolean; onOpen: (id: string) => void }) {
  const { t } = useTranslation();
  const { lang } = useLanguage();
  const href = useHref(`/photo/${photo.id}`);
  // An undated photo's date is never shown as a day (AC-8.64).
  const date = photo.dateSource === "file" ? t("common.dateUnknown") : formatDate(photo.takenAt, lang);
  // An untitled photo is labelled with the first 8 characters of its id (AC-8.49).
  const title = photo.title.trim() === "" ? photo.id.slice(0, 8) : photo.title;
  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (!(e.target instanceof Element) || !e.target.closest("a")) return;
    e.preventDefault();
    onOpen(photo.id);
  };
  return (
    // The card's own link handles keyboard (Enter) and middle clicks; plain clicks become in-app navigation.
    <div onClick={onClick}>
      <ThumbnailCard
        src={requested ? imageUrl(size, photo) : undefined}
        loading="eager"
        alt={t("gallery.photoAlt", { title, date })}
        width={photo.sizes.thumb.width}
        height={photo.sizes.thumb.height}
        title={title}
        subtitle={date}
        href={href}
      />
    </div>
  );
}

export interface MasonryProps {
  photos: readonly Photo[];
  onOpen: (id: string) => void;
}

/**
 * Shortest-column masonry. DOM order equals data order; positions are absolute and every box has
 * its final size before its image loads (AC-8.37). Only boxes near the viewport are mounted, and
 * only those in the request range get an image URL; once requested, a thumbnail keeps it.
 */
export function Masonry({ photos, onOpen }: MasonryProps) {
  const ref = useRef<HTMLDivElement>(null);
  const width = useWidth(ref);
  const viewport = useViewport(ref);
  const columns = columnsForWidth(width);
  const { placements, height } = useMemo(
    () => layoutMasonry(photos.map((p) => p.sizes.thumb), width, columns, GAP),
    [photos, width, columns],
  );
  // Photos in the request range now; once requested, a thumbnail keeps its URL (state adjusted during render).
  const wanted = useMemo(() => {
    if (!viewport || width === 0) return [];
    const range = requestRange(viewport);
    return photos.filter((_, i) => {
      const pl = placements[i];
      return pl !== undefined && intersects(pl.top, pl.height, range);
    }).map((p) => p.id);
  }, [viewport, width, photos, placements]);
  const [requested, setRequested] = useState<ReadonlySet<string>>(() => new Set());
  if (wanted.some((id) => !requested.has(id))) setRequested(new Set([...requested, ...wanted]));

  const mounted = viewport && width > 0 ? mountRange(viewport) : null;
  return (
    <div ref={ref} data-columns={columns} className="relative w-full" style={{ height }}>
      {mounted
        ? photos.map((photo, i) => {
            const pl = placements[i];
            if (!pl || !intersects(pl.top, pl.height, mounted)) return null;
            return (
              <div
                key={photo.id}
                data-photo-id={photo.id}
                data-column={pl.column}
                className="absolute"
                style={{ left: pl.left, top: pl.top, width: pl.width, height: pl.height }}
              >
                <Thumb photo={photo} size={wallImageSize(columns, photo.sizes.thumb.width, pl.width)} requested={requested.has(photo.id)} onOpen={onOpen} />
              </div>
            );
          })
        : null}
    </div>
  );
}
