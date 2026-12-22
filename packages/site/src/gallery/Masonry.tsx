import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type RefObject } from "react";
import { useHref } from "react-router";
import type { Photo } from "@gallery/shared";
import { ThumbnailCard, formatDate, useLanguage, useTranslation } from "@gallery/ui";
import { imageUrl } from "../env.ts";
import { columnsForWidth, layoutMasonry } from "./masonry.ts";

const GAP = 12;
/** Above this many photos only those near the viewport are mounted (AC-8.2: fast filter changes). */
export const VIRTUALIZE_ABOVE = 300;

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

/** The vertical range of the container that is near the viewport, in container coordinates. */
function useVisibleRange(ref: RefObject<HTMLElement | null>, enabled: boolean): [number, number] {
  const [range, setRange] = useState<[number, number]>([0, Number.POSITIVE_INFINITY]);
  useEffect(() => {
    if (!enabled) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const el = ref.current;
      if (!el) return;
      const top = el.getBoundingClientRect().top;
      const vh = window.innerHeight;
      setRange([-top - vh, -top + vh * 2]);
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
  }, [ref, enabled]);
  return enabled ? range : [Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY];
}

function Thumb({ photo, onOpen }: { photo: Photo; onOpen: (id: string) => void }) {
  const { t } = useTranslation();
  const { lang } = useLanguage();
  const href = useHref(`/photo/${photo.id}`);
  const date = formatDate(photo.takenAt, lang);
  const title = photo.title.trim() === "" ? t("gallery.untitled") : photo.title;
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
        src={imageUrl("thumb", photo.id)}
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

/** Shortest-column masonry. DOM order equals data order; positions are absolute. */
export function Masonry({ photos, onOpen }: MasonryProps) {
  const ref = useRef<HTMLDivElement>(null);
  const width = useWidth(ref);
  const columns = columnsForWidth(width);
  const { placements, height } = useMemo(
    () => layoutMasonry(photos.map((p) => p.sizes.thumb), width, columns, GAP),
    [photos, width, columns],
  );
  const [from, to] = useVisibleRange(ref, photos.length > VIRTUALIZE_ABOVE);
  return (
    <div ref={ref} data-columns={columns} className="relative w-full" style={{ height }}>
      {photos.map((photo, i) => {
        const pl = placements[i];
        if (!pl || pl.top + pl.height < from || pl.top > to) return null;
        return (
          <div
            key={photo.id}
            data-photo-id={photo.id}
            data-column={pl.column}
            className="absolute"
            style={{ left: pl.left, top: pl.top, width: pl.width }}
          >
            <Thumb photo={photo} onOpen={onOpen} />
          </div>
        );
      })}
    </div>
  );
}
