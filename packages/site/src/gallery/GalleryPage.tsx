import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import { Button, FilterIcon, useTranslation } from "@gallery/ui";
import { useGallery, useSiteConfig } from "../data/context.tsx";
import { scrollMemory, type PhotoLocationState } from "../layout/scroll-memory.ts";
import { Loading, LoadError } from "../layout/status.tsx";
import { EmptyState } from "./EmptyState.tsx";
import { FilterPanel } from "./FilterPanel.tsx";
import { applyFilters, clearFilters, hasActiveFilters, parseFilters, serializeFilters, type Filters } from "./filters.ts";
import { loadPlan, nextYearToLoad, planComplete, shownPhotos } from "./loading.ts";
import { Masonry } from "./Masonry.tsx";
import { SortMenu } from "./SortMenu.tsx";
import { TagBar } from "./TagBar.tsx";
import { YearBar } from "./YearBar.tsx";

/** Loads the next year when it scrolls into view. Re-keyed per year, so a short page keeps loading. */
function Sentinel({ onVisible }: { onVisible: () => void }) {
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
  return <div ref={ref} data-testid="year-sentinel" aria-hidden="true" className="h-px w-full" />;
}

export function GalleryPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { store, snapshot } = useGallery();
  const { commonTags } = useSiteConfig();
  const [panelOpen, setPanelOpen] = useState(false);
  const filters = useMemo(() => parseFilters(params), [params]);
  const { index } = snapshot;
  const plan = useMemo(() => (index ? loadPlan(index, filters) : undefined), [index, filters]);

  useEffect(() => {
    if (!plan) return;
    if (plan.mode === "all") void store.ensureYears(plan.years);
    else if (plan.years[0] !== undefined) void store.ensureYears([plan.years[0]]);
  }, [plan, store]);

  const years = snapshot.years;
  // "all" mode (a tag filter or the default "recently added" sort) waits until every year has
  // answered, so the wall never reshuffles as years arrive and no thumbnail is requested for a
  // place a photo is about to leave; the progress bar shows meanwhile.
  const settled = plan ? plan.years.every((y) => years.has(y) || snapshot.failed.has(y)) : false;
  const waitForAll = plan?.mode === "all" && !settled;
  const result = useMemo(
    () => (plan && !waitForAll ? applyFilters(shownPhotos(plan, { years }), filters) : []),
    [plan, waitForAll, years, filters],
  );
  const complete = plan ? planComplete(plan, years) : false;
  const next = plan?.mode === "progressive" ? nextYearToLoad(plan, years) : undefined;
  const failed = plan ? plan.years.filter((y) => snapshot.failed.has(y)) : [];
  const loadingAll = plan?.mode === "all" && !complete && failed.length === 0;
  const loadedCount = plan ? plan.years.filter((y) => years.has(y)).length : 0;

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

  // Going back to this entry: restore the scroll position saved before the photo opened.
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
    scrollMemory.take(location.key);
    window.scrollTo(0, y);
  }, [location.key, result.length, complete]);

  const loadNext = useCallback(() => {
    if (next !== undefined) void store.ensureYears([next]);
  }, [next, store]);

  if (snapshot.indexStatus === "error") {
    return (
      <LoadError
        onRetry={() => {
          void store.loadIndex();
        }}
      />
    );
  }
  if (!index || !plan) return <Loading />;

  const active = hasActiveFilters(filters);
  return (
    <>
      <div className="mx-auto flex w-full max-w-screen-2xl items-center gap-2 px-4 py-2">
        <TagBar
          index={index}
          selected={filters.tags}
          onChange={(tags) => {
            setFilters({ ...filters, tags });
          }}
        />
        <div className="flex shrink-0 items-center gap-2">
          <Button
            variant="outline"
            aria-label={t("gallery.panel.open")}
            onClick={() => {
              setPanelOpen(true);
            }}
          >
            <FilterIcon />
            <span className="hidden md:inline">{t("gallery.panel.open")}</span>
          </Button>
          <SortMenu
            value={filters.sort}
            onChange={(sort) => {
              setFilters({ ...filters, sort });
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
            setFilters(next);
          }}
        />
      </div>
      <section aria-label={t("gallery.photosRegion")} className="mx-auto w-full max-w-screen-2xl px-4 pb-8">
        {loadingAll ? (
          <div role="status" className="mb-3 flex items-center gap-3 text-sm text-muted-foreground">
            <span>{t("gallery.loadingProgress", { loaded: loadedCount, total: plan.years.length })}</span>
            <span className="h-1 flex-1 overflow-hidden rounded bg-muted">
              <span className="block h-full bg-primary" style={{ width: `${(loadedCount / Math.max(1, plan.years.length)) * 100}%` }} />
            </span>
          </div>
        ) : null}
        {active && complete ? (
          <p role="status" className="mb-3 text-sm text-muted-foreground">
            {t("gallery.result", { count: result.length })}
          </p>
        ) : null}
        {result.length > 0 ? <Masonry photos={result} onOpen={openPhoto} /> : null}
        {complete && result.length === 0 ? (
          <EmptyState
            filters={filters}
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
        {next !== undefined && failed.length === 0 && years.size > 0 ? <Sentinel key={next} onVisible={loadNext} /> : null}
      </section>
      <FilterPanel
        open={panelOpen}
        onOpenChange={setPanelOpen}
        index={index}
        filters={filters}
        onChange={setFilters}
        commonTags={commonTags}
      />
    </>
  );
}
