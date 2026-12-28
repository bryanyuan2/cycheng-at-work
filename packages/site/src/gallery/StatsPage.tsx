import { useCallback, useLayoutEffect } from "react";
import { NavigationType, useLocation, useNavigate, useNavigationType } from "react-router";
import { useTranslation } from "@gallery/ui";
import { useGallery } from "../data/context.tsx";
import { OPEN_AT_TOP } from "../layout/main-pages.ts";
import { scrollMemory } from "../layout/scroll-memory.ts";
import { Loading, LoadError } from "../layout/status.tsx";
import { yearOfDay } from "./filters.ts";
import { yearChoices } from "./loading.ts";
import { YearCalendar } from "./YearCalendar.tsx";

/** Room kept above a focused day: the pinned header, and the day's tooltip under it. */
const SCROLL_PADDING = "calc(var(--site-header-h, 0px) + 2.5rem)";

/** The photo statistics page (FR-8, AC-8.85): one calendar per year with dated photos, newest first. */
export function StatsPage() {
  const { t } = useTranslation();
  const { store, snapshot } = useGallery();
  const { index } = snapshot;
  const { key } = useLocation();
  const navigationType = useNavigationType();
  const navigate = useNavigate();
  const ready = index !== undefined;

  // Every calendar has its full height at once, so going back can restore the scroll position right
  // away (AC-8.86). The position is recorded as it changes, so any way of leaving the page counts.
  // Only going back restores: StrictMode runs the effect twice, and after a link the second run
  // would find the position of the page before.
  useLayoutEffect(() => {
    if (!ready) return;
    const y = navigationType === NavigationType.Pop ? scrollMemory.peek(key) : undefined;
    if (y !== undefined) window.scrollTo(0, y);
    const record = () => {
      scrollMemory.save(key, window.scrollY);
    };
    window.addEventListener("scroll", record, { passive: true });
    record();
    return () => {
      window.removeEventListener("scroll", record);
    };
  }, [ready, key, navigationType]);

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.style.scrollPaddingTop = SCROLL_PADDING;
    return () => {
      root.style.removeProperty("scroll-padding-top");
    };
  }, []);

  const openDay = useCallback(
    (date: string) => {
      void navigate(`/?year=${String(yearOfDay(date))}&date=${date}`, { state: OPEN_AT_TOP });
    },
    [navigate],
  );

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

  return (
    <div className="mx-auto flex w-full max-w-screen-2xl flex-col gap-8 px-4 pt-3.5 pb-8">
      {/* For screen readers only (owner request of 2026-12-28): the side menu names the page. */}
      <h1 className="sr-only">{t("site.stats.title")}</h1>
      {yearChoices(index).years.map(({ year, count }) => (
        <YearCalendar
          key={year}
          year={year}
          count={count}
          reserveSpace
          onSelectDate={openDay}
        />
      ))}
    </div>
  );
}
