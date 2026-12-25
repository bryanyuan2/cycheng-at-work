import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { GalleryIndex } from "@gallery/shared";
import { Button, ChevronRightIcon, Dropdown, formatDate, useLanguage, useTranslation, type Language } from "@gallery/ui";
import { useGallery } from "../data/context.tsx";
import { Loading, LoadError } from "../layout/status.tsx";
import { buildWeeks, calendarYear, calendarYears, dayCounts, LEVELS, levelOf, levelVar, monthColumns, type DayCell } from "./calendar.ts";
import type { Filters } from "./filters.ts";

const LOCALE_TAG: Record<Language, string> = { "zh-TW": "zh-TW", en: "en-US" };

/** Minimum day cell size and the gap between cells, in px (FR-8.1). */
const CELL_MIN = 12;
const GAP = 3;

/** Rows (Sunday = 0) that carry a weekday label: Monday, Wednesday and Friday. */
const LABELLED_WEEKDAYS = [1, 3, 5] as const;

/** A chevron pointing down, turned up while open: the ui package's right chevron, rotated. */
export function CalendarChevron({ up = false }: { up?: boolean }) {
  return <ChevronRightIcon className={`shrink-0 transition-transform motion-reduce:transition-none ${up ? "-rotate-90" : "rotate-90"}`} />;
}

/** The twelve short month names of the page language. */
function monthNames(lang: Language): string[] {
  const fmt = new Intl.DateTimeFormat(LOCALE_TAG[lang], { month: "short", timeZone: "UTC" });
  return Array.from({ length: 12 }, (_, m) => fmt.format(new Date(Date.UTC(2023, m, 1))));
}

/** Short weekday names of the page language, Sunday first (1 January 2023 was a Sunday). */
function weekdayNames(lang: Language): string[] {
  const fmt = new Intl.DateTimeFormat(LOCALE_TAG[lang], { weekday: "short", timeZone: "UTC" });
  return Array.from({ length: 7 }, (_, d) => fmt.format(new Date(Date.UTC(2023, 0, 1 + d))));
}

export interface PhotoCalendarProps {
  /** Id of the box, named by the toggle button's `aria-controls`. */
  id: string;
  open: boolean;
  index: Pick<GalleryIndex, "years"> & Partial<Pick<GalleryIndex, "undatedCount">>;
  filters: Pick<Filters, "year" | "date">;
  /** Called with the chosen day (`YYYY-MM-DD`); the page toggles the day filter. */
  onSelectDate: (date: string) => void;
}

/**
 * The photo calendar box (FR-8.1, AC-8.55 to 8.58), between the year row and the photo area.
 * While collapsed the box is `hidden` and empty, so it requests nothing. Below sm it never shows
 * (AC-8.73): phones get no calendar.
 */
export function PhotoCalendar({ id, open, index, filters, onSelectDate }: PhotoCalendarProps) {
  return (
    <div id={id} hidden={!open} data-testid="photo-calendar" className="mx-auto w-full max-w-screen-2xl px-4 pb-3 max-sm:hidden">
      {open ? <CalendarBody index={index} filters={filters} onSelectDate={onSelectDate} /> : null}
    </div>
  );
}

function CalendarBody({ index, filters, onSelectDate }: Omit<PhotoCalendarProps, "id" | "open">) {
  const { t } = useTranslation();
  const { lang } = useLanguage();
  const { store, snapshot } = useGallery();

  // A year chosen in the menu changes only the calendar; it is dropped as soon as the filters change.
  const filterKey = `${String(filters.year)}|${String(filters.date)}`;
  const [chosen, setChosen] = useState<number | undefined>(undefined);
  const [seenKey, setSeenKey] = useState(filterKey);
  if (seenKey !== filterKey) {
    setSeenKey(filterKey);
    setChosen(undefined);
  }
  const shown = chosen ?? calendarYear(filters, index);
  const menu = useMemo(() => calendarYears(index, shown), [index, shown]);
  const count = menu.find((y) => y.year === shown)?.count ?? 0;

  // Only the shown year's file, and only when it has dated photos; the store skips loaded years.
  useEffect(() => {
    if (shown !== undefined && count > 0) void store.ensureYears([shown]);
  }, [store, shown, count]);

  const photos = shown === undefined ? undefined : snapshot.years.get(shown);
  // A year with dated photos shows its grid only once its file is in: a loading state meanwhile,
  // and an error with a retry when it failed (never a grid of empty days under a non-zero title).
  const failed = shown !== undefined && count > 0 && photos === undefined && snapshot.failed.has(shown);
  const ready = count === 0 || photos !== undefined;
  const weeks = useMemo(() => (shown === undefined ? [] : buildWeeks(shown, dayCounts(photos ?? [], shown))), [shown, photos]);
  const counts = useMemo(() => new Map(weeks.flat().flatMap((c) => (c ? [[c.date, c.count] as const] : []))), [weeks]);
  const months = useMemo(() => (shown === undefined ? [] : monthColumns(shown)), [shown]);
  const monthText = useMemo(() => monthNames(lang), [lang]);
  const weekdayText = useMemo(() => weekdayNames(lang), [lang]);

  // On narrow screens the grid scrolls inside its box; start at the latest weeks.
  const scroller = useRef<HTMLDivElement>(null);

  // The day tooltip: one element for the whole grid, placed above the hovered or focused cell.
  // Pointer events are taken from the grid (event delegation) so disabled days get one too.
  const frame = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<{ date: string; x: number; y: number } | null>(null);
  const showTip = (target: EventTarget) => {
    const cellEl = target instanceof Element ? target.closest<HTMLElement>("[data-date]") : null;
    const box = frame.current;
    const date = cellEl?.dataset.date;
    if (!cellEl || !box || date === undefined) return;
    const c = cellEl.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    setTip({ date, x: c.left + c.width / 2 - b.left, y: c.top - b.top });
  };
  // Keep the tooltip inside the box, so it never widens the page at phone width.
  useLayoutEffect(() => {
    const el = tipRef.current;
    const box = frame.current;
    if (!el || !box || !tip) return;
    const half = el.offsetWidth / 2;
    el.style.left = `${String(Math.min(Math.max(tip.x, half), box.clientWidth - half))}px`;
  }, [tip]);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [shown, ready]);

  if (shown === undefined) return null;

  const describe = (c: DayCell) => {
    const date = formatDate(c.date, lang);
    return c.count === 0 ? t("gallery.calendar.dayNone", { date }) : t("gallery.calendar.day", { date, count: c.count });
  };

  return (
    <div ref={frame} className="relative rounded-md border border-border px-4 pt-3 pb-2">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="text-base font-medium">
          {t("gallery.calendar.title", { year: shown, count })}
        </h2>
        <Dropdown
          aria-label={t("gallery.calendar.year")}
          label={
            <>
              {String(shown)}
              <CalendarChevron />
            </>
          }
          options={menu.map((y) => ({ value: String(y.year), label: String(y.year) }))}
          value={String(shown)}
          onValueChange={(v) => {
            setChosen(Number(v));
          }}
        />
      </div>
      {failed ? (
        <LoadError
          onRetry={() => {
            void store.ensureYears([shown]);
          }}
        />
      ) : !ready ? (
        <Loading />
      ) : (
        <>
          <div
            ref={scroller}
            data-testid="calendar-grid"
            className="overflow-x-auto pb-1 [scrollbar-width:thin]"
            onPointerOver={(e) => {
              showTip(e.target);
            }}
            onPointerLeave={() => {
              setTip(null);
            }}
            onFocus={(e) => {
              showTip(e.target);
            }}
            onBlur={() => {
              setTip(null);
            }}
            onScroll={() => {
              setTip(null);
            }}
          >
            <div
              role="group"
              aria-label={t("gallery.calendar.title", { year: shown, count })}
              className="grid"
              style={{
                gridTemplateColumns: `auto repeat(${String(weeks.length)}, minmax(${String(CELL_MIN)}px, 1fr))`,
                gap: GAP,
              }}
            >
              {/* Month row: each label in the column of the week holding that month's 1st. */}
              {months.map((col, m) => (
                <span
                  key={m}
                  data-testid="calendar-month"
                  data-col={col}
                  className="relative h-4 whitespace-nowrap text-xs leading-4 text-muted-foreground"
                  style={{ gridRow: 1, gridColumn: col + 2 }}
                >
                  <span className="absolute left-0">{monthText[m]}</span>
                </span>
              ))}
              {Array.from({ length: 7 }, (_, row) => (
                <span
                  key={`w${String(row)}`}
                  className="flex items-center justify-end pr-1 text-xs leading-none whitespace-nowrap text-muted-foreground"
                  style={{ gridRow: row + 2, gridColumn: 1 }}
                >
                  {(LABELLED_WEEKDAYS as readonly number[]).includes(row) ? weekdayText[row] : null}
                </span>
              ))}
              {weeks.flatMap((week, col) =>
                week.map((c, row) => {
                  if (c === null) return null;
                  const level = levelOf(c.count);
                  const selected = filters.date === c.date;
                  const label = describe(c);
                  return (
                    <Button
                      key={c.date}
                      variant="ghost"
                      data-date={c.date}
                      data-level={level}
                      data-col={col}
                      data-row={row}
                      aria-label={label}
                      aria-pressed={selected}
                      disabled={c.count === 0}
                      onClick={() => {
                        onSelectDate(c.date);
                      }}
                      className={`block aspect-square h-auto w-full rounded-[2px] p-0 transition-none disabled:pointer-events-auto disabled:opacity-100 disabled:cursor-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring enabled:cursor-pointer enabled:hover:ring-1 enabled:hover:ring-foreground/60 ${
                        selected ? "outline-2 outline-offset-1 outline-foreground" : ""
                      }`}
                      style={{ gridRow: row + 2, gridColumn: col + 2, background: levelVar(level), minWidth: CELL_MIN, minHeight: CELL_MIN }}
                    />
                  );
                }),
              )}
            </div>
          </div>
          {tip ? (
            <div
              ref={tipRef}
              data-testid="calendar-tip"
              aria-hidden="true"
              className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full rounded-md border px-2 py-1 text-xs whitespace-nowrap shadow-md"
              style={{
                left: tip.x,
                top: tip.y - 6,
                background: "var(--tooltip-background)",
                color: "var(--tooltip-foreground)",
                borderColor: "var(--tooltip-border)",
              }}
            >
              {t("gallery.calendar.tip", { date: tip.date.replaceAll("-", "/"), count: counts.get(tip.date) ?? 0 })}
            </div>
          ) : null}
          <div className="mt-2 flex items-center justify-end gap-1 text-xs text-muted-foreground" data-testid="calendar-legend">
            <span>{t("gallery.calendar.less")}</span>
            {LEVELS.map((level) => (
              <span
                key={level}
                aria-hidden="true"
                data-level={level}
                className="inline-block rounded-[2px]"
                style={{ width: CELL_MIN, height: CELL_MIN, background: levelVar(level) }}
              />
            ))}
            <span>{t("gallery.calendar.more")}</span>
          </div>
        </>
      )}
    </div>
  );
}
