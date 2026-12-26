import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router";
import type { Photo } from "@gallery/shared";
import { cn, useLanguage, useTranslation } from "@gallery/ui";
import { imageUrl } from "../env.ts";
import { photoAlt } from "./labels.ts";

export interface SameDayStripProps {
  /** Every photo of the day, in order, the shown one included. */
  photos: readonly Photo[];
  currentId: string;
  /** History state kept for the opened photo, so the back button still returns to the wall. */
  state: unknown;
}

/** Thumbnails this far outside the strip's visible part are requested too. */
const NEAR = "0px 200px";

/** The other photos of the same day, in one row that scrolls sideways under the photo (AC-8.83). */
export function SameDayStrip({ photos, currentId, state }: SameDayStripProps) {
  const { t } = useTranslation();
  const { lang } = useLanguage();
  const scroller = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState<ReadonlySet<string>>(new Set());
  const ids = photos.map((p) => p.id).join(" ");

  // Center the shown photo by moving only the strip; scrollIntoView would move the page too. Before
  // the observer starts, so the first thumbnails requested are the ones around it.
  useLayoutEffect(() => {
    const box = scroller.current;
    const current = box?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!box || !current) return;
    const b = box.getBoundingClientRect();
    const c = current.getBoundingClientRect();
    box.scrollLeft += c.left + c.width / 2 - (b.left + b.width / 2);
  }, [currentId, ids]);

  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const io = new IntersectionObserver(
      (entries) => {
        const seen = entries.filter((e) => e.isIntersecting).map((e) => (e.target as HTMLElement).dataset.dayPhoto ?? "");
        if (seen.length > 0) setNear((old) => new Set([...old, ...seen]));
      },
      { root: box, rootMargin: NEAR },
    );
    for (const el of box.querySelectorAll("[data-day-photo]")) io.observe(el);
    return () => {
      io.disconnect();
    };
  }, [ids]);

  return (
    <nav aria-label={t("photo.sameDay.label")} data-testid="same-day" className="flex items-center gap-3 sm:gap-4">
      <div className="shrink-0 text-sm">
        <p className="font-semibold">{t("photo.sameDay.label")}</p>
        <p className="text-muted-foreground">{t("photo.sameDay.count", { count: photos.length })}</p>
      </div>
      <div ref={scroller} data-testid="same-day-scroller" className="flex min-w-0 flex-1 gap-2.5 overflow-x-auto p-1.5">
        {photos.map((p) => (
          <Link
            key={p.id}
            to={`/photo/${p.id}`}
            replace
            state={state}
            data-day-photo={p.id}
            aria-label={photoAlt(p, t, lang)}
            aria-current={p.id === currentId ? "true" : undefined}
            className={cn(
              "block h-12 w-16 shrink-0 overflow-hidden rounded-md bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:h-18 sm:w-24",
              p.id === currentId ? "outline-3 outline-offset-2 outline-primary focus-visible:outline-solid" : "hover:opacity-80",
            )}
          >
            {near.has(p.id) ? (
              <img src={imageUrl("thumb", p)} alt="" width={p.sizes.thumb.width} height={p.sizes.thumb.height} fetchPriority="low" className="size-full object-cover" />
            ) : null}
          </Link>
        ))}
      </div>
    </nav>
  );
}
