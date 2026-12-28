import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button, cn, formatDate, useLanguage, useTranslation, type Language } from "@gallery/ui";
import { useGallery } from "../data/context.tsx";
import { Loading, LoadError } from "../layout/status.tsx";
import { buildWeeks, dayCounts, LEVELS, levelOf, levelVar, monthColumns, type DayCell } from "./calendar.ts";

const LOCALE_TAG: Record<Language, string> = { "zh-TW": "zh-TW", en: "en-US" };

/** Minimum day cell size and the gap between cells, in px (FR-8.1). */
const CELL_MIN = 12;
const GAP = 3;

/** Rows (Sunday = 0) that carry a weekday label: Monday, Wednesday and Friday. */
const LABELLED_WEEKDAYS = [1, 3, 5] as const;

/** The grid's scroll box: on narrow screens the grid is wider than it. */
const SCROLLER_CLASS = "overflow-x-auto pb-1 [scrollbar-width:thin]";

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

/** The grid of one year with its month and weekday labels; the day cells are its children. */
function YearGrid({ year, label, columns, children }: { year: number; label: string; columns: number; children: ReactNode }) {
  const { lang } = useLanguage();
  const months = useMemo(() => monthColumns(year), [year]);
  const monthText = useMemo(() => monthNames(lang), [lang]);
  const weekdayText = useMemo(() => weekdayNames(lang), [lang]);
  return (
    <div
      role="group"
      aria-label={label}
      className="grid"
      style={{
        gridTemplateColumns: `auto repeat(${String(columns)}, minmax(${String(CELL_MIN)}px, 1fr))`,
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
      {children}
    </div>
  );
}

function Legend() {
  const { t } = useTranslation();
  return (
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
  );
}

/**
 * The room a year's grid and legend will take, drawn with the same elements but unseen (one day
 * column gives the rows their height), with the loading state or the error in the middle. So the
 * years below keep their place when a file arrives late or fails (AC-8.85).
 */
function ReservedGrid({ year, columns, children }: { year: number; columns: number; children: ReactNode }) {
  return (
    <div className="relative">
      <div aria-hidden="true" className="invisible">
        <div className={SCROLLER_CLASS}>
          <YearGrid year={year} label="" columns={columns}>
            {Array.from({ length: 7 }, (_, row) => (
              <span
                key={row}
                className="block aspect-square w-full"
                style={{ gridRow: row + 2, gridColumn: 2, minWidth: CELL_MIN, minHeight: CELL_MIN }}
              />
            ))}
          </YearGrid>
        </div>
        <Legend />
      </div>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  );
}

export interface YearCalendarProps {
  year: number;
  /** The year's dated public photos in index.json; with 0 no file is requested. */
  count: number;
  /** The chosen day, or null for none; left out where days only lead elsewhere (no pressed state). */
  selectedDate?: string | null;
  /** Called with the chosen day (`YYYY-MM-DD`). */
  onSelectDate: (date: string) => void;
  /** Right end of the title line. */
  actions?: ReactNode;
  /** Keeps the grid's full height while the year file loads or when it failed. */
  reserveSpace?: boolean;
  className?: string;
}

/**
 * One year of photos per day (FR-8.1, AC-8.56): title, week grid, day tooltip and legend. It loads
 * the year's file itself. Used by the wall's calendar box and, once per year, by the statistics page.
 */
export function YearCalendar({ year, count, selectedDate, onSelectDate, actions, reserveSpace = false, className }: YearCalendarProps) {
  const { t } = useTranslation();
  const { lang } = useLanguage();
  const { store, snapshot } = useGallery();

  // Only this year's file, and only when it has dated photos; the store skips loaded years.
  useEffect(() => {
    if (count > 0) void store.ensureYears([year]);
  }, [store, year, count]);

  const photos = snapshot.years.get(year);
  // A year with dated photos shows its grid only once its file is in: a loading state meanwhile,
  // and an error with a retry when it failed (never a grid of empty days under a non-zero title).
  const failed = count > 0 && photos === undefined && snapshot.failed.has(year);
  const ready = count === 0 || photos !== undefined;
  const weeks = useMemo(() => buildWeeks(year, dayCounts(photos ?? [], year)), [year, photos]);
  const counts = useMemo(() => new Map(weeks.flat().flatMap((c) => (c ? [[c.date, c.count] as const] : []))), [weeks]);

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
  }, [year, ready]);

  // Kept between renders: the statistics page shows thousands of cells, and every arriving year
  // file or shown tooltip renders the calendar again.
  const cells = useMemo(() => {
    const describe = (c: DayCell) => {
      const date = formatDate(c.date, lang);
      return c.count === 0 ? t("gallery.calendar.dayNone", { date }) : t("gallery.calendar.day", { date, count: c.count });
    };
    return weeks.flatMap((week, col) =>
      week.map((c, row) => {
        if (c === null) return null;
        const level = levelOf(c.count);
        const selected = selectedDate === c.date;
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
            aria-pressed={selectedDate === undefined ? undefined : selected}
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
    );
  }, [weeks, selectedDate, onSelectDate, t, lang]);

  const title = t("gallery.calendar.title", { year, count });
  const status = failed ? (
    <LoadError
      onRetry={() => {
        void store.ensureYears([year]);
      }}
    />
  ) : (
    <Loading />
  );

  return (
    <div ref={frame} data-testid="calendar-box" className={cn("relative", className)}>
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="text-base font-medium">{title}</h2>
        {actions}
      </div>
      {ready ? (
        <>
          <div
            ref={scroller}
            data-testid="calendar-grid"
            className={SCROLLER_CLASS}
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
            <YearGrid year={year} label={title} columns={weeks.length}>
              {cells}
            </YearGrid>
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
          <Legend />
        </>
      ) : reserveSpace ? (
        <ReservedGrid year={year} columns={weeks.length}>
          {status}
        </ReservedGrid>
      ) : (
        status
      )}
    </div>
  );
}
