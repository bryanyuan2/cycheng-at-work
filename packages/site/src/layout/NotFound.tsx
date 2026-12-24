import { lazy, Suspense, useMemo } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { Button, CheckIcon, TagChip, useTranslation } from "@gallery/ui";
import { useGallery } from "../data/context.tsx";
import { DEFAULT_SORT, parseFilters, serializeFilters, UNKNOWN_YEAR, type Filters } from "../gallery/filters.ts";
import { sortLabel } from "../gallery/labels.ts";
import { SortMenu } from "../gallery/SortMenu.tsx";
import { TagBar } from "../gallery/TagBar.tsx";
import { YEAR_CHIP_CLASS, YearBar } from "../gallery/YearBar.tsx";
import { isPhotoLocationState } from "./scroll-memory.ts";

// d3 loads only when a not-found page shows, so the wall's bundle does not grow.
const PixelCamera = lazy(() => import("./PixelCamera.tsx"));

/** Filters to offer: the wall's (when a photo was opened from it), else the address's own. */
function useCarriedFilters(): { filters: Filters; search: string } {
  const location = useLocation();
  const search = location.search;
  const state: unknown = location.state;
  const filters = useMemo(() => parseFilters(isPhotoLocationState(state) ? state.search : search), [search, state]);
  return { filters, search };
}

/**
 * Friendly not-found page: "photo" for unknown or hidden photo ids, "page" for other paths.
 * The wall's own filter bars sit on top, unchanged; changing a filter there goes back to the
 * wall with the new filters. Below, a pixel camera (d3), the message, the carried filters as
 * chips (a click drops that filter and goes back to the wall with the rest) and a link home.
 */
export function NotFound({ variant }: { variant: "photo" | "page" }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { snapshot } = useGallery();
  const { index } = snapshot;
  const photo = variant === "photo";
  const { filters, search } = useCarriedFilters();
  const hasAny = filters.tags.length > 0 || filters.year !== undefined || filters.sort !== DEFAULT_SORT;
  // Keeps parameters that are not filters, such as `lang`.
  const toWall = (f: Filters) => ({ pathname: "/", search: serializeFilters(f, new URLSearchParams(search)).toString() });
  const go = (f: Filters) => {
    void navigate(toWall(f));
  };

  return (
    <>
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
            <div className="flex shrink-0 items-center gap-2">
              <SortMenu
                value={filters.sort}
                onChange={(sort) => {
                  go({ ...filters, sort });
                }}
              />
            </div>
          </div>
          <div className="mx-auto flex w-full max-w-screen-2xl px-4 pb-2">
            <YearBar
              index={index}
              selected={filters.year}
              onChange={(year) => {
                const next: Filters = { ...filters };
                if (year === undefined) delete next.year;
                else next.year = year;
                go(next);
              }}
            />
          </div>
        </>
      ) : null}

      <section className="mx-auto flex w-full max-w-3xl flex-col items-center gap-4 px-4 py-10 text-center sm:py-16">
        <Suspense fallback={<div className="h-20 w-24 sm:h-24 sm:w-28" />}>
          <PixelCamera />
        </Suspense>
        <h1 className="text-2xl font-semibold">{photo ? t("photo.notFound.title") : t("site.notFound.title")}</h1>
        <p className="max-w-xl text-muted-foreground">{photo ? t("photo.notFound.description") : t("site.notFound.description")}</p>

        {hasAny ? (
          <div data-testid="not-found-filters" className="flex w-full max-w-xl flex-col items-center gap-2 rounded-md border border-border bg-card p-4">
            <p className="text-sm font-semibold">{t("site.notFound.filters")}</p>
            <div className="flex flex-wrap justify-center gap-2">
              {filters.tags.map((tag) => (
                <TagChip
                  key={tag}
                  label={tag}
                  selected
                  icon={<CheckIcon />}
                  onClick={() => {
                    go({ ...filters, tags: filters.tags.filter((x) => x !== tag) });
                  }}
                />
              ))}
              {filters.year === undefined ? null : (
                <TagChip
                  label={filters.year === UNKNOWN_YEAR ? t("gallery.years.unknown") : String(filters.year)}
                  selected
                  className={YEAR_CHIP_CLASS.selected}
                  icon={<CheckIcon />}
                  onClick={() => {
                    const next: Filters = { ...filters };
                    delete next.year;
                    go(next);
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
            <p className="text-sm text-muted-foreground">{t("site.notFound.filtersHint")}</p>
          </div>
        ) : null}

        <div className="flex flex-wrap justify-center gap-3">
          <Button asChild>
            <Link to="/">{photo ? t("photo.notFound.back") : t("common.backToHome")}</Link>
          </Button>
        </div>
      </section>
    </>
  );
}
