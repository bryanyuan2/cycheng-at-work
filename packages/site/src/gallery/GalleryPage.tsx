import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useReducer, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import type { YearKey } from "@gallery/shared";
import { Button, useTranslation } from "@gallery/ui";
import { useGallery } from "../data/context.tsx";
import { scrollMemory, type PhotoLocationState } from "../layout/scroll-memory.ts";
import { Loading, LoadError } from "../layout/status.tsx";
import { EmptyState } from "./EmptyState.tsx";
import { applyFilters, clearFilters, hasActiveFilters, parseFilters, serializeFilters, yearOfDay, type Filters } from "./filters.ts";
import { initialYears, loadPlan, nextYearToLoad, planComplete, shownPhotos, wallPageSize } from "./loading.ts";
import { FilterRow } from "./FilterRow.tsx";
import { Masonry } from "./Masonry.tsx";
import { CalendarChevron, PhotoCalendar } from "./PhotoCalendar.tsx";
import { SortMenu } from "./SortMenu.tsx";
import { TagBar } from "./TagBar.tsx";
import { usePhone } from "./use-phone.ts";
import { tagChoices } from "./year-tags.ts";
import { YearBar } from "./YearBar.tsx";

/** After "Load more" was pressed once: shows the next page when the end of the wall comes near (AC-8.72). */
function MoreSentinel({ onVisible }: { onVisible: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) onVisible();
      },
      { rootMargin: "800px 0px" },
    );
    io.observe(el);
    return () => {
      io.disconnect();
    };
  }, [onVisible]);
  return <div ref={ref} data-testid="more-sentinel" aria-hidden="true" className="h-px w-full" />;
}

/** The wall's page size for the current viewport width, following resizes (AC-8.72). */
function usePageSize(): number {
  const [size, setSize] = useState(() => wallPageSize(window.innerWidth));
  useEffect(() => {
    const update = () => {
      setSize(wallPageSize(window.innerWidth));
    };
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("resize", update);
    };
  }, []);
  return size;
}

function addYears(years: ReadonlySet<YearKey>, more: readonly YearKey[]): ReadonlySet<YearKey> {
  return more.every((y) => years.has(y)) ? years : new Set([...years, ...more]);
}

export function GalleryPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { store, snapshot } = useGallery();
  const { index } = snapshot;
  // A URL without `year` shows every year (owner decision of 2026-12-26, AC-8.68).
  const filters = useMemo(() => parseFilters(params), [params]);
  const plan = useMemo(() => (index ? loadPlan(index, filters) : undefined), [index, filters]);
  // The photo calendar is collapsed on every page load, except when the URL holds a day (AC-8.55).
  const [calendarOpen, setCalendarOpen] = useState(() => filters.date !== undefined);
  const calendarId = useId();
  const phone = usePhone();

  // The years this wall asked for: a year that failed for the statistics page or the calendar only is
  // not the wall's error, and is asked for again once the wall needs it.
  const [requested, addRequested] = useReducer(addYears, new Set<YearKey>());
  const requestYears = useCallback(
    (wanted: readonly YearKey[]) => {
      addRequested(wanted);
      void store.ensureYears(wanted);
    },
    [store],
  );
  const hasFailed = (y: YearKey) => requested.has(y) && snapshot.failed.has(y);

  useEffect(() => {
    if (plan) requestYears(initialYears(plan));
  }, [plan, requestYears]);

  const years = snapshot.years;
  // "all" mode (a tag filter or the default "recently added" sort) waits until every year has
  // answered, so the wall never reshuffles as years arrive and no thumbnail is requested for a
  // place a photo is about to leave; the progress bar shows meanwhile.
  const settled = plan ? plan.years.every((y) => years.has(y) || hasFailed(y)) : false;
  const waitForAll = plan?.mode === "all" && !settled;
  const result = useMemo(
    () => (plan && !waitForAll ? applyFilters(shownPhotos(plan, { years }), filters) : []),
    [plan, waitForAll, years, filters],
  );
  // The shown year's own tags, counted from the file the wall loads anyway (AC-8.78).
  const { year } = filters;
  const yearPhotos = year === undefined ? undefined : years.get(year);
  const yearFailed = year !== undefined && hasFailed(year);
  const choices = useMemo(
    () => (index ? tagChoices(index, year, yearPhotos, yearFailed) : undefined),
    [index, year, yearPhotos, yearFailed],
  );
  const complete = plan ? planComplete(plan, years) : false;
  const next = plan?.mode === "progressive" ? nextYearToLoad(plan, years) : undefined;
  const failed = plan ? plan.years.filter(hasFailed) : [];
  const loadingAll = plan?.mode === "all" && !complete && failed.length === 0;
  const loadedCount = plan ? plan.years.filter((y) => years.has(y)).length : 0;

  // "Load more" (AC-8.72): before the press the wall shows one page (30 on phones, 60 from tablet
  // width up); the press adds a page, and from then on the wall grows a page at a time as it
  // scrolls. A new filter or sort in the URL starts again from one page (the language does not);
  // going back to an entry of the wall restores the count it had. `limit` null: not pressed.
  const pageSize = usePageSize();
  const filterKey = JSON.stringify(parseFilters(params));
  const [paging, setPaging] = useState<{ filterKey: string; limit: number | null }>(() => ({
    filterKey,
    limit: scrollMemory.peekShown(location.key) ?? null,
  }));
  if (paging.filterKey !== filterKey) setPaging({ filterKey, limit: scrollMemory.peekShown(location.key) ?? null });
  const autoMore = paging.limit !== null;
  const limit = paging.limit ?? pageSize;
  const shown = useMemo(() => result.slice(0, limit), [result, limit]);
  const hasMore = failed.length === 0 && (result.length > limit || next !== undefined);
  // In progressive mode a step that needs photos beyond the loaded years loads the next year,
  // one at a time, until the page is full or none is left. The first page never does.
  const yearToFill = autoMore && result.length < limit && failed.length === 0 ? next : undefined;
  useEffect(() => {
    if (yearToFill !== undefined) requestYears([yearToFill]);
  }, [yearToFill, requestYears]);
  const showMore = useCallback(() => {
    setPaging((p) => ({ ...p, limit: (p.limit ?? pageSize) + pageSize }));
  }, [pageSize]);
  // The button is pressed once, after the first page; from then on the wall grows as it scrolls,
  // a page at a time, and only once the current page is full (so a year still loading waits).

  const setFilters = useCallback(
    (f: Filters) => {
      setParams(serializeFilters(f, params), { replace: true });
    },
    [params, setParams],
  );

  const openPhoto = useCallback(
    (id: string) => {
      scrollMemory.save(location.key, window.scrollY);
      const state: PhotoLocationState = { fromWall: true, search: location.search };
      void navigate(`/photo/${id}`, { state });
    },
    [location.key, location.search, navigate],
  );

  // Going back to this entry: restore the scroll position it was left at.
  const restored = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (restored.current === location.key) return;
    const y = scrollMemory.peek(location.key);
    if (y === undefined) {
      restored.current = location.key;
      return;
    }
    if (result.length === 0 && !complete) return; // wait until photos are there to scroll to
    restored.current = location.key;
    window.scrollTo(0, y);
  }, [location.key, result.length, complete]);

  // The position and the count are recorded as they change, so any way of leaving the wall counts
  // (AC-8.72, AC-8.86); not while a saved position still waits for its photos.
  useLayoutEffect(() => {
    if (paging.limit !== null) scrollMemory.saveShown(location.key, paging.limit);
  }, [location.key, paging.limit]);
  useLayoutEffect(() => {
    const record = () => {
      if (restored.current === location.key) scrollMemory.save(location.key, window.scrollY);
    };
    window.addEventListener("scroll", record, { passive: true });
    record();
    return () => {
      window.removeEventListener("scroll", record);
    };
  }, [location.key]);

  // The pinned row's height, so the page keeps focused thumbnails clear of the pinned block
  // (scroll-padding-top covers the header and this row; AC-8.70).
  const pinnedRef = useRef<HTMLDivElement>(null);
  const ready = index !== undefined && plan !== undefined;
  useLayoutEffect(() => {
    const el = pinnedRef.current;
    if (!ready || !el) return;
    const root = document.documentElement;
    const publish = () => {
      root.style.setProperty("--wall-filters-h", `${String(el.getBoundingClientRect().height)}px`);
    };
    publish();
    root.style.scrollPaddingTop = "calc(var(--site-header-h, 0px) + var(--wall-filters-h, 0px))";
    const ro = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(publish);
    ro?.observe(el);
    return () => {
      ro?.disconnect();
      root.style.removeProperty("--wall-filters-h");
      root.style.removeProperty("scroll-padding-top");
    };
  }, [ready]);

  if (snapshot.indexStatus === "error") {
    return (
      <LoadError
        onRetry={() => {
          void store.loadIndex();
        }}
      />
    );
  }
  if (!index || !plan || !choices) return <Loading />;

  // With a filter: the result once complete; with none: the index.json total at once (AC-8.65).
  const active = hasActiveFilters(filters);
  const total = index.years.reduce((sum, y) => sum + y.count, 0) + index.undatedCount;
  const count = active ? (complete ? result.length : undefined) : total;
  const yearBar = (
    <YearBar
      index={index}
      selected={filters.year}
      date={filters.date}
      dateCount={complete ? result.length : undefined}
      onChange={(year) => {
        // Another year or "All years" drops the day filter too (AC-8.58).
        const next: Filters = { ...filters };
        delete next.date;
        if (year === undefined) delete next.year;
        else next.year = year;
        setFilters(next);
      }}
      onClearDate={() => {
        const next: Filters = { ...filters };
        delete next.date;
        setFilters(next);
      }}
    />
  );
  return (
    <>
      {/* The filter row stays pinned under the pinned header (owner request, 2026-12-25, AC-8.70). */}
      <div ref={pinnedRef} data-testid="sticky-filters" className="sticky top-[var(--site-header-h,0px)] z-20 bg-background">
        <FilterRow
          roomy={filters.date !== undefined}
          years={yearBar}
          tags={
            <TagBar
              index={index}
              choices={choices}
              selected={filters.tags}
              onChange={(tags, outside) => {
                const next: Filters = { ...filters, tags };
                if (outside) {
                  // No photo of the shown year has it: show every year instead of an empty wall (AC-8.79).
                  delete next.year;
                  delete next.date;
                }
                setFilters(next);
              }}
            />
          }
        >
          {/* Phones have the sort menu in the header (AC-8.14) and no calendar (AC-8.73). */}
          {phone ? null : (
            <SortMenu
              className="ml-auto h-8 shrink-0 rounded-full"
              value={filters.sort}
              onChange={(sort) => {
                setFilters({ ...filters, sort });
              }}
            />
          )}
          <Button
            size="sm"
            aria-expanded={calendarOpen}
            aria-controls={calendarId}
            onClick={() => {
              setCalendarOpen((o) => !o);
              // The button is pinned but the box is not: bring the box into view (AC-8.55).
              window.scrollTo(0, 0);
            }}
            className="shrink-0 gap-1 rounded-full max-sm:hidden bg-calendar-toggle font-normal leading-5 whitespace-nowrap text-calendar-toggle-foreground hover:bg-calendar-toggle/85"
          >
            <CalendarChevron up={calendarOpen} />
            {t("gallery.calendar.toggle")}
          </Button>
        </FilterRow>
      </div>
      {/* From 640 px up the row's own counts say this, so the text is for screen readers only (AC-8.65). */}
      {count !== undefined ? (
        <p role="status" data-testid="photo-count" className="mx-auto w-full max-w-screen-2xl px-4 pb-2 text-sm text-muted-foreground sm:sr-only">
          {t("gallery.result", { count })}
        </p>
      ) : null}
      <PhotoCalendar
        id={calendarId}
        open={calendarOpen}
        index={index}
        filters={filters}
        onSelectDate={(date) => {
          // Choosing the chosen day again removes it and keeps its year (AC-8.58).
          const next: Filters = { ...filters, year: yearOfDay(date) };
          if (filters.date === date) delete next.date;
          else next.date = date;
          setFilters(next);
        }}
      />
      <section aria-label={t("gallery.photosRegion")} className="mx-auto w-full max-w-screen-2xl px-4 pb-8">
        {loadingAll ? (
          <div role="status" className="mb-3 flex items-center gap-3 text-sm text-muted-foreground">
            <span>{t("gallery.loadingProgress", { loaded: loadedCount, total: plan.years.length })}</span>
            <span className="h-1 flex-1 overflow-hidden rounded bg-muted">
              <span className="block h-full bg-primary" style={{ width: `${(loadedCount / Math.max(1, plan.years.length)) * 100}%` }} />
            </span>
          </div>
        ) : null}
        {shown.length > 0 ? <Masonry photos={shown} onOpen={openPhoto} /> : null}
        {complete && result.length === 0 ? (
          <EmptyState
            filters={filters}
            onChange={setFilters}
            onClear={() => {
              setFilters(clearFilters(filters));
            }}
          />
        ) : null}
        {!complete && result.length === 0 && failed.length === 0 ? <Loading /> : null}
        {failed.length > 0 ? (
          <LoadError
            partial={result.length > 0}
            onRetry={() => {
              void store.ensureYears(failed);
            }}
          />
        ) : null}
      </section>
      {autoMore && hasMore && shown.length >= limit ? <MoreSentinel key={limit} onVisible={showMore} /> : null}
      {/* "Load more" sits alone in the wall's footer, centered, after the first page only (owner decision of 2026-12-25, AC-8.72). */}
      {!autoMore && hasMore && result.length > 0 ? (
        <footer data-testid="load-more" className="mx-auto flex w-full max-w-screen-2xl justify-center px-4 pb-10">
          <Button
            variant="outline"
            onClick={showMore}
            className="min-w-48"
          >
            {t("gallery.loadMore")}
          </Button>
        </footer>
      ) : null}
    </>
  );
}
