import { lazy, Suspense, useMemo } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import {
  Button,
  CheckIcon,
  formatDate,
  TagChip,
  useLanguage,
  useTranslation,
} from "@gallery/ui";
import { useGallery } from "../data/context.tsx";
import {
  DEFAULT_SORT,
  defaultYear,
  parseFilters,
  resolveYear,
  serializeFilters,
  urlFilters,
  UNKNOWN_YEAR,
  type Filters,
} from "../gallery/filters.ts";
import { sortLabel } from "../gallery/labels.ts";
import { TagBar } from "../gallery/TagBar.tsx";
import { YEAR_CHIP_CLASS, YearBar } from "../gallery/YearBar.tsx";
import { isPhotoLocationState } from "./scroll-memory.ts";

// d3 loads only when a not-found page shows, so the wall's bundle does not grow (AC-8.62).
const PixelCamera = lazy(() => import("./PixelCamera.tsx"));

/** Filters to offer: the wall's (when a photo was opened from it), else the address's own. */
function useCarriedFilters(): Filters {
  const location = useLocation();
  const state: unknown = location.state;
  return useMemo(
    () =>
      parseFilters(
        isPhotoLocationState(state) ? state.search : location.search,
      ),
    [location.search, state],
  );
}

/**
 * Friendly not-found page: "photo" for unknown or hidden photo ids, "page" for other paths.
 * The wall's tag bar row and year row sit on top, unchanged; a pixel camera, the message, the
 * carried filters as chips (choosing one drops it and goes back to the wall) and a link home follow.
 */
export function NotFound({ variant }: { variant: "photo" | "page" }) {
  const { t } = useTranslation();
  const { lang } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const { snapshot } = useGallery();
  const { index } = snapshot;
  const photo = variant === "photo";
  const filters = useCarriedFilters();
  // The year row shows the default year for a missing `year`, as on the wall (AC-8.68).
  const fallback = useMemo(() => (index ? defaultYear(index, new Date()) : undefined), [index]);
  const shown = resolveYear(filters, fallback);
  const hasAny =
    filters.tags.length > 0 ||
    filters.year !== undefined ||
    filters.date !== undefined ||
    filters.sort !== DEFAULT_SORT;
  // Parameters that are not filters (such as `lang`) always come from the page's own URL.
  const go = (f: Filters) => {
    void navigate({
      pathname: "/",
      search: serializeFilters(
        f,
        new URLSearchParams(location.search),
      ).toString(),
    });
  };
  const without = (...keys: ("year" | "date")[]): Filters => {
    const { year, date, ...rest } = filters;
    return {
      ...rest,
      ...(year !== undefined && !keys.includes("year") ? { year } : {}),
      ...(date !== undefined && !keys.includes("date") ? { date } : {}),
    };
  };

  return (
    <div data-testid="not-found">
      {index ? (
        <>
          <div className="mx-auto flex w-full max-w-screen-2xl items-center gap-2 px-4 py-2">
            <TagBar
              index={index}
              selected={filters.tags}
              onChange={(tags) => {
                go({ ...filters, tags });
              }}
            />
          </div>
          <div className="mx-auto w-full max-w-screen-2xl px-4 pb-2">
            <YearBar
              index={index}
              selected={shown.year}
              date={shown.date}
              onChange={(year) => {
                const next = without("date", "year");
                delete next.allYears;
                if (year !== undefined) next.year = year;
                go(urlFilters(next, fallback));
              }}
              onClearDate={() => {
                go(without("date"));
              }}
            />
          </div>
        </>
      ) : null}

      <section className="mx-auto flex w-full max-w-3xl flex-col items-center gap-4 px-4 py-10 text-center sm:py-16">
        <Suspense
          fallback={
            <div
              data-testid="pixel-camera-placeholder"
              className="aspect-[4/3] w-24 sm:w-28"
            />
          }
        >
          <PixelCamera />
        </Suspense>
        <h1 className="text-2xl font-semibold">
          {photo ? t("photo.notFound.title") : t("site.notFound.title")}
        </h1>
        <p className="max-w-xl text-muted-foreground">
          {photo
            ? t("photo.notFound.description")
            : t("site.notFound.description")}
        </p>

        {hasAny ? (
          <div
            data-testid="not-found-filters"
            className="flex w-full max-w-xl flex-col items-center gap-2 rounded-md border border-border bg-card p-4"
          >
            <p className="text-sm font-semibold">
              {t("site.notFound.filters")}
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {filters.tags.map((tag) => (
                <TagChip
                  key={tag}
                  label={tag}
                  selected
                  icon={<CheckIcon />}
                  onClick={() => {
                    go({
                      ...filters,
                      tags: filters.tags.filter((x) => x !== tag),
                    });
                  }}
                />
              ))}
              {filters.year === undefined ? null : (
                <TagChip
                  label={
                    filters.year === UNKNOWN_YEAR
                      ? t("gallery.years.unknown")
                      : String(filters.year)
                  }
                  selected
                  className={YEAR_CHIP_CLASS.selected}
                  icon={<CheckIcon />}
                  onClick={() => {
                    // Dropping the year means every year, not the default one (AC-8.68).
                    go({ ...without("year", "date"), allYears: true });
                  }}
                />
              )}
              {filters.date === undefined ? null : (
                <TagChip
                  label={formatDate(filters.date, lang)}
                  title={t("gallery.calendar.date")}
                  selected
                  className={YEAR_CHIP_CLASS.selected}
                  icon={<CheckIcon />}
                  onClick={() => {
                    go(without("date"));
                  }}
                />
              )}
              {filters.sort === DEFAULT_SORT ? null : (
                <TagChip
                  label={sortLabel(t, filters.sort)}
                  onClick={() => {
                    go({ ...filters, sort: DEFAULT_SORT });
                  }}
                />
              )}
            </div>
            <p className="text-sm text-muted-foreground">
              {t("site.notFound.filtersHint")}
            </p>
          </div>
        ) : null}

        <Button asChild>
          <Link to="/">
            {photo ? t("photo.notFound.back") : t("common.backToHome")}
          </Link>
        </Button>
      </section>
    </div>
  );
}
