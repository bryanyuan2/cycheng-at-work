import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useLocation, useNavigate, useParams } from "react-router";
import { isMd5, type Photo } from "@gallery/shared";
import {
  ArrowLeftIcon,
  Button,
  ChevronLeftIcon,
  ChevronRightIcon,
  PhotoFrame,
  TagChip,
  exifSummary,
  formatDate,
  shootingSummary,
  useLanguage,
  useTranslation,
} from "@gallery/ui";
import { useGallery, useSiteConfig } from "../data/context.tsx";
import { imageUrl } from "../env.ts";
import { CommentsSlot } from "../features/comments/CommentsSlot.tsx";
import { DownloadSlot } from "../features/download/DownloadSlot.tsx";
import { MapSlot } from "../features/map/MapSlot.tsx";
import { applyFilters, parseFilters, serializeFilters, DEFAULT_FILTERS } from "../gallery/filters.ts";
import { NotFound } from "../layout/NotFound.tsx";
import { isPhotoLocationState } from "../layout/scroll-memory.ts";
import { Loading, LoadError } from "../layout/status.tsx";
import { ExifTable } from "./ExifTable.tsx";
import { CopyLinkButton, usePhotoUrl } from "./CopyLinkButton.tsx";
import { imageObjectJsonLd, scriptSafeJson } from "./jsonld.ts";
import { LicenseInfo } from "./LicenseInfo.tsx";

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

/** `/photo/<id>`: looks the year up in index.json, then loads only that year's JSON. */
export function PhotoPage() {
  const { id = "" } = useParams();
  const { store, snapshot } = useGallery();
  const { index } = snapshot;
  const year = index && isMd5(id) ? index.photoYears[id] : undefined;

  useEffect(() => {
    if (year !== undefined) void store.ensureYears([year]);
  }, [year, store]);

  if (snapshot.indexStatus === "error") {
    return (
      <LoadError
        onRetry={() => {
          void store.loadIndex();
        }}
      />
    );
  }
  if (!index) return <Loading />;
  if (year === undefined) return <NotFound variant="photo" />;
  const photos = snapshot.years.get(year);
  if (!photos) {
    if (snapshot.failed.has(year)) {
      return (
        <LoadError
          onRetry={() => {
            void store.ensureYears([year]);
          }}
        />
      );
    }
    return <Loading />;
  }
  const photo = photos.find((p) => p.id === id && !p.hidden);
  if (!photo) return <NotFound variant="photo" />;
  return <PhotoView photo={photo} />;
}

function PhotoView({ photo }: { photo: Photo }) {
  const { t } = useTranslation();
  const { lang } = useLanguage();
  const config = useSiteConfig();
  const navigate = useNavigate();
  const location = useLocation();
  const { snapshot } = useGallery();
  const state: unknown = location.state;
  const fromWall = isPhotoLocationState(state) ? state : undefined;

  // Previous and next follow the wall's filters and order; a pasted link uses the default order.
  const wallFilters = useMemo(() => (fromWall ? parseFilters(fromWall.search) : DEFAULT_FILTERS), [fromWall]);
  const neighbours = useMemo(() => {
    const filters = wallFilters;
    const loaded = [...snapshot.years.values()].flat();
    let list = applyFilters(loaded, filters);
    if (!list.some((p) => p.id === photo.id)) list = applyFilters(snapshot.years.get(photo.year) ?? [], { ...DEFAULT_FILTERS, sort: filters.sort });
    const at = list.findIndex((p) => p.id === photo.id);
    return { prev: at > 0 ? list[at - 1] : undefined, next: at >= 0 ? list[at + 1] : undefined };
  }, [wallFilters, snapshot.years, photo.id, photo.year]);

  const go = useCallback(
    (target: Photo | undefined) => {
      if (target) void navigate(`/photo/${target.id}`, { replace: true, state });
    },
    [navigate, state],
  );

  const back = useCallback(() => {
    if (fromWall) void navigate(-1);
    else void navigate("/");
  }, [fromWall, navigate]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [photo.id]);

  // The listener reads the latest handlers through a ref, so a key pressed right after a
  // navigation never acts on the previous photo's neighbours.
  const keys = useRef({ go, back, neighbours });
  useLayoutEffect(() => {
    keys.current = { go, back, neighbours };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || isTyping(e.target)) return;
      if (document.querySelector('[role="menu"], [role="dialog"]')) return;
      const k = keys.current;
      if (e.key === "ArrowLeft") k.go(k.neighbours.prev);
      else if (e.key === "ArrowRight") k.go(k.neighbours.next);
      else if (e.key === "Escape") k.back();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  const date = formatDate(photo.takenAt, lang);
  const hasTitle = photo.title.trim() !== "";
  const name = hasTitle ? photo.title : t("gallery.untitled");
  const pageUrl = usePhotoUrl(photo.id);
  const src = imageUrl("large", photo);
  const summary = exifSummary({ takenAt: photo.takenAt, camera: photo.exif.camera, lens: photo.exif.lens }, lang);
  const shooting = shootingSummary(photo.exif, t);
  const jsonLd = imageObjectJsonLd({ name, contentUrl: src, pageUrl, license: photo.license, lang, config });

  return (
    <>
      <PhotoFrame
        src={src}
        alt={t("gallery.photoAlt", { title: name, date })}
        width={photo.sizes.large.width}
        height={photo.sizes.large.height}
        controls={
          <>
            <Button variant="ghost" onClick={back}>
              <ArrowLeftIcon />
              <span>{t("photo.close")}</span>
            </Button>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="icon"
                aria-label={t("photo.prev")}
                disabled={!neighbours.prev}
                onClick={() => {
                  go(neighbours.prev);
                }}
              >
                <ChevronLeftIcon />
              </Button>
              <Button
                variant="outline"
                size="icon"
                aria-label={t("photo.next")}
                disabled={!neighbours.next}
                onClick={() => {
                  go(neighbours.next);
                }}
              >
                <ChevronRightIcon />
              </Button>
              <CopyLinkButton id={photo.id} title={name} />
            </div>
          </>
        }
        details={
          <div data-testid="photo-details" className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <h1 className="text-xl font-semibold break-words">{hasTitle ? photo.title : date}</h1>
              {summary ? (
                <p data-testid="exif-summary" className="text-sm text-muted-foreground">
                  {summary}
                </p>
              ) : null}
              {shooting ? (
                <p data-testid="shooting-summary" aria-label={t("photo.exif.shootingLabel")} className="text-sm text-muted-foreground">
                  {shooting}
                </p>
              ) : null}
            </div>
            {photo.description.trim() !== "" ? <p className="whitespace-pre-line break-words">{photo.description}</p> : null}
            {photo.tags.length > 0 ? (
              <section aria-label={t("photo.tags")} className="flex flex-wrap gap-2">
                {photo.tags.map((tag) => (
                  <TagChip
                    key={tag}
                    label={tag}
                    onClick={() => {
                      // Back to the wall with this tag, in the sort the wall had (the default when opened directly).
                      const search = serializeFilters({ tags: [tag], sort: wallFilters.sort }).toString();
                      void navigate({ pathname: "/", search: `?${search}` });
                    }}
                  />
                ))}
              </section>
            ) : null}
            <ExifTable photo={photo} />
            <LicenseInfo license={photo.license} config={config} />
            <MapSlot photo={photo} />
            <DownloadSlot photo={photo} />
          </div>
        }
      />
      <div className="mx-auto w-full max-w-6xl px-4">
        <CommentsSlot photo={photo} />
      </div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: scriptSafeJson(jsonLd) }} />
    </>
  );
}
