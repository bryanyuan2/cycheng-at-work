import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type SyntheticEvent } from "react";
import { useLocation, useNavigate, useParams } from "react-router";
import { isMd5, type GalleryIndex, type Photo } from "@gallery/shared";
import {
  ArrowLeftIcon,
  Button,
  ChevronLeftIcon,
  ChevronRightIcon,
  PhotoFrame,
  CheckIcon,
  cn,
  TagChip,
  formatNumber,
  useLanguage,
  useTranslation,
} from "@gallery/ui";
import { useGallery, useSiteConfig } from "../data/context.tsx";
import { imageUrl } from "../env.ts";
import { CommentsSlot } from "../features/comments/CommentsSlot.tsx";
import { DownloadSlot } from "../features/download/DownloadSlot.tsx";
import { MapSlot } from "../features/map/MapSlot.tsx";
import { ViewCount } from "../features/views/ViewCount.tsx";
import { parseFilters, serializeFilters, DEFAULT_FILTERS } from "../gallery/filters.ts";
import { usePhone } from "../gallery/use-phone.ts";
import { PhoneMenu } from "../layout/PhoneMenu.tsx";
import { NotFound } from "../layout/NotFound.tsx";
import { isPhotoLocationState } from "../layout/scroll-memory.ts";
import { Loading, LoadError } from "../layout/status.tsx";
import { ExifSection } from "./ExifSection.tsx";
import { CopyLinkButton, usePhotoUrl } from "./CopyLinkButton.tsx";
import { imageObjectJsonLd, scriptSafeJson } from "./jsonld.ts";
import { photoAlt, photoName } from "./labels.ts";
import { LicenseInfo } from "./LicenseInfo.tsx";
import { photoPlace, sameDayPhotos } from "./place.ts";
import { SameDayStrip } from "./SameDayStrip.tsx";
import { TOOL_BUTTON_CLASS } from "./toolbar.ts";

/** Round button over a side of the photo; the inverted colors read on any picture, in both themes. */
const SIDE_BUTTON_CLASS = "size-11 rounded-full bg-foreground/80 text-background shadow-md hover:bg-foreground sm:size-12";

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

/**
 * `/photo/<id>`: looks the year up in index.json, then loads only that year's JSON
 * (photos-unknown.json for an undated photo, `photoYears` "unknown").
 */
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
  return <PhotoView photo={photo} index={index} />;
}

function PhotoView({ photo, index }: { photo: Photo; index: GalleryIndex }) {
  const { t } = useTranslation();
  const { lang } = useLanguage();
  const config = useSiteConfig();
  const phone = usePhone();
  const navigate = useNavigate();
  const location = useLocation();
  const { store, snapshot } = useGallery();
  const state: unknown = location.state;
  const fromWall = isPhotoLocationState(state) ? state : undefined;

  // Previous and next follow the wall's filters and order; a pasted link uses the default order.
  const wallFilters = useMemo(() => (fromWall ? parseFilters(fromWall.search) : DEFAULT_FILTERS), [fromWall]);
  const shown = fromWall ? wallFilters : undefined;
  const place = useMemo(() => photoPlace(photo, shown, index, snapshot), [photo, shown, index, snapshot]);
  const sameDay = useMemo(() => sameDayPhotos(photo, wallFilters.sort, snapshot), [photo, wallFilters.sort, snapshot]);

  // The last photo of the loaded files with more to come: load what follows, so "next" goes on. A
  // failed file is not asked for again by itself; the next button stays enabled and retries it.
  const { missing } = place;
  const failed = missing.some((y) => snapshot.failed.has(y));
  useEffect(() => {
    if (missing.length > 0 && !failed) void store.ensureYears(missing);
  }, [missing, failed, store]);

  const go = useCallback(
    (target: Photo | undefined) => {
      if (target) void navigate(`/photo/${target.id}`, { replace: true, state });
    },
    [navigate, state],
  );

  const goNext = useCallback(() => {
    if (place.next) go(place.next);
    else if (failed) void store.ensureYears(missing);
  }, [place.next, go, failed, missing, store]);

  const back = useCallback(() => {
    if (fromWall) void navigate(-1);
    else void navigate("/");
  }, [fromWall, navigate]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [photo.id]);

  // The listener reads the latest handlers through a ref, so a key pressed right after a
  // navigation never acts on the previous photo's neighbours.
  const keys = useRef({ go, goNext, back, place });
  useLayoutEffect(() => {
    keys.current = { go, goNext, back, place };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || isTyping(e.target)) return;
      if (document.querySelector('[role="menu"], [role="dialog"]')) return;
      const k = keys.current;
      if (e.key === "ArrowLeft") k.go(k.place.prev);
      else if (e.key === "ArrowRight") k.goNext();
      else if (e.key === "Escape") k.back();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  const name = photoName(photo);
  const pageUrl = usePhotoUrl(photo.id);
  // Phones show the medium image (AC-8.77); structured data always names the large one.
  const src = imageUrl(phone ? "medium" : "large", photo);
  // The frame has no load callback, so the page listens on the way down to the main image.
  const [settledId, setSettledId] = useState<string>();
  const onImageSettled = (e: SyntheticEvent) => {
    if (e.target instanceof HTMLImageElement && e.target.getAttribute("src") === src) setSettledId(photo.id);
  };
  const position = place.position && { position: formatNumber(place.position.at, lang), total: formatNumber(place.position.total, lang) };
  const jsonLd = imageObjectJsonLd({ name, contentUrl: imageUrl("large", photo), pageUrl, license: photo.license, lang, config });

  return (
    // On phones the toolbar lies over the app header's place (AC-8.86).
    <div className={phone ? "-mt-14" : "contents"} onLoadCapture={onImageSettled} onErrorCapture={onImageSettled}>
      <PhotoFrame
        src={src}
        placeholderSrc={imageUrl("thumb", photo)}
        alt={photoAlt(photo, t, lang)}
        width={photo.sizes.large.width}
        height={photo.sizes.large.height}
        controls={
          <>
            <Button variant="ghost" className={cn(TOOL_BUTTON_CLASS, "-ml-3 font-semibold sm:px-3")} onClick={back}>
              <ArrowLeftIcon />
              <span className="max-sm:sr-only">{typeof shown?.year === "number" ? t("photo.closeYear", { year: shown.year }) : t("photo.close")}</span>
            </Button>
            {position ? (
              <p data-testid="photo-position" className="text-sm whitespace-nowrap text-muted-foreground">
                <span className="max-sm:sr-only">{t("photo.position", position)}</span>
                <span aria-hidden="true" className="sm:hidden">
                  {t("photo.positionShort", position)}
                </span>
              </p>
            ) : null}
            <div data-phone-header={phone ? "" : undefined} className="ml-auto flex items-center max-sm:-mr-3 sm:gap-2">
              <CopyLinkButton id={photo.id} />
              <DownloadSlot photo={photo} />
              {phone ? <PhoneMenu /> : null}
            </div>
          </>
        }
        previous={
          <Button
            size="icon"
            className={SIDE_BUTTON_CLASS}
            aria-label={t("photo.prev")}
            disabled={!place.prev}
            onClick={() => {
              go(place.prev);
            }}
          >
            <ChevronLeftIcon className="size-6" />
          </Button>
        }
        next={
          <Button
            size="icon"
            className={SIDE_BUTTON_CLASS}
            aria-label={t("photo.next")}
            disabled={!place.next && !failed}
            onClick={goNext}
          >
            <ChevronRightIcon className="size-6" />
          </Button>
        }
        below={sameDay.length > 1 ? <SameDayStrip photos={sameDay} currentId={photo.id} state={state} /> : null}
        details={
          <div data-testid="photo-details" className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <h1 className="text-xl font-semibold break-words">{name}</h1>
              <ViewCount photoId={photo.id} imageSettled={settledId === photo.id} />
            </div>
            {photo.description.trim() !== "" ? <p className="whitespace-pre-line break-words">{photo.description}</p> : null}
            {photo.tags.length > 0 ? (
              <section aria-label={t("photo.tags")} className="flex flex-wrap gap-2">
                {photo.tags.map((tag) => (
                  <TagChip
                    key={tag}
                    label={tag}
                    // The photo carries this tag: shown as the tag bar's selected chip (AC-8.66).
                    selected
                    icon={<CheckIcon />}
                    onClick={() => {
                      // Back to the wall with this tag, in the sort, year and date the wall had (the defaults when
                      // opened directly): tags and the year are independent (AC-8.42, 2026-12-25).
                      const search = serializeFilters({ ...wallFilters, tags: [tag] }).toString();
                      void navigate({ pathname: "/", search: `?${search}` });
                    }}
                  />
                ))}
              </section>
            ) : null}
            <ExifSection photo={photo} />
            <LicenseInfo license={photo.license} config={config} />
            <MapSlot photo={photo} />
          </div>
        }
      />
      <div className="mx-auto w-full max-w-screen-2xl px-4">
        <CommentsSlot photo={photo} />
      </div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: scriptSafeJson(jsonLd) }} />
    </div>
  );
}
