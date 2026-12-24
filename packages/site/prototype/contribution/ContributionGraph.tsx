import { Dropdown } from "@gallery/ui";
import { useEffect, useId, useMemo, useRef, useState } from "react";

/**
 * PROTOTYPE (not wired into the site yet): a GitHub-style calendar of photos per day.
 * One column per week, rows Sunday (top) to Saturday (bottom), one table per year.
 * Strings are local to the prototype; on integration they move to locales/*.json.
 */

/** Five levels, lightest (no photos) to darkest; GitHub's current palette. */
export const LEVEL_COLORS = {
  light: ["#eff2f5", "#aceebb", "#4ac26b", "#2da44e", "#116329"],
  dark: ["#151b23", "#033a16", "#196c2e", "#2ea043", "#56d364"],
} as const;

/** Lower bound of photos per day for levels 1 to 4 (fixed, so a level means the same every year). */
export const LEVEL_THRESHOLDS = [1, 2, 4, 10] as const;

export function levelOf(count: number): number {
  let level = 0;
  for (const [i, min] of LEVEL_THRESHOLDS.entries()) if (count >= min) level = i + 1;
  return level;
}

export type Lang = "zh-TW" | "en";

const TEXT = {
  "zh-TW": {
    title: (n: number, y: number) => `${String(y)} 年共 ${String(n)} 張相片`,
    year: "選擇年份",
    // Owner request: the legend stays in English in every language.
    less: "Less",
    more: "More",
    view: "年曆檢視",
    show: "顯示相片日曆",
    hide: "收合相片日曆",
    day: (d: string, n: number) => (n === 0 ? `${d}：沒有相片` : `${d}：${String(n)} 張相片`),
    months: ["1月", "2月", "3月", "4月", "5月", "6月", "7月", "8月", "9月", "10月", "11月", "12月"],
    weekdays: ["", "一", "", "三", "", "五", ""],
  },
  en: {
    title: (n: number, y: number) => `${String(n)} ${n === 1 ? "photo" : "photos"} in ${String(y)}`,
    year: "Choose a year",
    less: "Less",
    more: "More",
    view: "Calendar view",
    show: "Show photo calendar",
    hide: "Hide photo calendar",
    day: (d: string, n: number) =>
      n === 0 ? `No photos on ${d}` : `${String(n)} ${n === 1 ? "photo" : "photos"} on ${d}`,
    months: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
    weekdays: ["", "Mon", "", "Wed", "", "Fri", ""],
  },
} as const;

const DAY_MS = 86_400_000;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

interface Cell {
  date: string;
  count: number;
}

/** Weeks of a year (UTC arithmetic, no time-zone drift); days outside the year are null. */
export function buildWeeks(year: number, counts: ReadonlyMap<string, number>): (Cell | null)[][] {
  const first = Date.UTC(year, 0, 1);
  const last = Date.UTC(year, 11, 31);
  const start = first - new Date(first).getUTCDay() * DAY_MS;
  const weeks: (Cell | null)[][] = [];
  for (let t = start; t <= last; t += 7 * DAY_MS) {
    const week: (Cell | null)[] = [];
    for (let d = 0; d < 7; d++) {
      const day = t + d * DAY_MS;
      if (day < first || day > last) week.push(null);
      else {
        const date = iso(day);
        week.push({ date, count: counts.get(date) ?? 0 });
      }
    }
    weeks.push(week);
  }
  return weeks;
}

/** Column of each month's label: the week holding its 1st, skipped when too close to the last one. */
function monthColumns(year: number, weeks: number): { month: number; col: number }[] {
  const start = Date.UTC(year, 0, 1) - new Date(Date.UTC(year, 0, 1)).getUTCDay() * DAY_MS;
  const out: { month: number; col: number }[] = [];
  for (let m = 0; m < 12; m++) {
    const col = Math.floor((Date.UTC(year, m, 1) - start) / (7 * DAY_MS));
    const prev = out.at(-1);
    if (col < weeks && (!prev || col - prev.col >= 3)) out.push({ month: m, col });
  }
  return out;
}

export interface ContributionGraphProps {
  years: number[];
  year: number;
  onYearChange: (year: number) => void;
  /** Photos per day, keyed YYYY-MM-DD, for the chosen year. */
  counts: ReadonlyMap<string, number>;
  lang: Lang;
  dark: boolean;
  onDayClick?: (date: string) => void;
  selectedDate?: string;
}

const CELL = 11;
const GAP = 3;

export function ContributionGraph(props: ContributionGraphProps) {
  const { years, year, onYearChange, counts, lang, dark, onDayClick, selectedDate } = props;
  const text = TEXT[lang];
  const colors = dark ? LEVEL_COLORS.dark : LEVEL_COLORS.light;
  const weeks = useMemo(() => buildWeeks(year, counts), [year, counts]);
  const months = useMemo(() => monthColumns(year, weeks.length), [year, weeks.length]);
  const total = useMemo(() => [...counts.values()].reduce((a, b) => a + b, 0), [counts]);
  const [hover, setHover] = useState<Cell | null>(null);
  // Collapsed by default; the header row (title, year menu, toggle) always shows.
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const scroller = useRef<HTMLDivElement>(null);
  // On narrow screens the grid scrolls; start at the latest weeks, like GitHub.
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [year, open]);

  return (
    <section className="w-full">
      <div className="mb-2 flex items-center justify-end gap-3">
        <div className="flex items-center gap-2">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          title={open ? text.hide : text.show}
          onClick={() => {
            setOpen(!open);
          }}
          className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-md px-3 text-sm border border-border bg-background hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <svg
            viewBox="0 0 24 24"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className={`transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
          {text.view}
        </button>
        </div>
      </div>

      <div id={panelId} hidden={!open} className="rounded-md border border-border px-4 pt-3 pb-2">
        {/* Title and year menu live inside the calendar: hidden until the calendar is opened. */}
        <div className="mb-2 flex items-center justify-between gap-3">
          <h2 className="text-base font-medium" aria-live="polite">
            {text.title(total, year)}
          </h2>
            <Dropdown
              aria-label={text.year}
              label={
                <>
                  {String(year)}
                  <span aria-hidden="true">▾</span>
                </>
              }
              options={years.map((y) => ({ value: String(y), label: String(y) }))}
              value={String(year)}
              onValueChange={(v) => {
                onYearChange(Number(v));
              }}
            />
        </div>
        {/* Scrolls sideways on narrow screens; the grid itself never shrinks. */}
        <div ref={scroller} className="overflow-x-auto [scrollbar-width:thin]">
          <div
            className="grid"
            style={{
              gridTemplateColumns: `auto repeat(${String(weeks.length)}, minmax(${String(CELL)}px, 1fr))`,
              columnGap: GAP,
              rowGap: GAP,
            }}
          >
            {/* Month row */}
            <span />
            {weeks.map((_, col) => {
              const m = months.find((x) => x.col === col);
              return (
                <span key={col} className="relative h-4 text-xs text-muted-foreground">
                  {m && <span className="absolute left-0 whitespace-nowrap">{text.months[m.month]}</span>}
                </span>
              );
            })}
            {/* Seven day rows, Sunday first */}
            {Array.from({ length: 7 }, (_, row) => (
              <Row
                key={row}
                label={text.weekdays[row] ?? ""}
                cells={weeks.map((w) => w[row] ?? null)}
                colors={colors}
                selectedDate={selectedDate}
                onHover={setHover}
                onDayClick={onDayClick}
                describe={text.day}
              />
            ))}
          </div>
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="min-h-4 tabular-nums">{hover ? text.day(hover.date, hover.count) : ""}</span>
          <span className="ml-auto flex items-center gap-1" aria-hidden="true">
            {text.less}
            {colors.map((c, i) => (
              <span
                key={c}
                title={legendRange(i)}
                className="inline-block rounded-[2px] outline outline-1 -outline-offset-1 outline-black/5"
                style={{ width: CELL, height: CELL, background: c }}
              />
            ))}
            {text.more}
          </span>
        </div>
      </div>
    </section>
  );
}

function legendRange(level: number): string {
  if (level === 0) return "0";
  const min = LEVEL_THRESHOLDS[level - 1] ?? 0;
  const next = LEVEL_THRESHOLDS[level];
  return next === undefined ? `${String(min)}+` : min === next - 1 ? String(min) : `${String(min)}–${String(next - 1)}`;
}

interface RowProps {
  label: string;
  cells: (Cell | null)[];
  colors: readonly string[];
  selectedDate: string | undefined;
  onHover: (c: Cell | null) => void;
  onDayClick: ((date: string) => void) | undefined;
  describe: (d: string, n: number) => string;
}

function Row({ label, cells, colors, selectedDate, onHover, onDayClick, describe }: RowProps) {
  return (
    <>
      <span className="flex items-center justify-end pr-1 text-xs leading-none text-muted-foreground">{label}</span>
      {cells.map((c, i) =>
        c === null ? (
          <span key={i} />
        ) : (
          <button
            key={c.date}
            type="button"
            aria-label={describe(c.date, c.count)}
            title={describe(c.date, c.count)}
            disabled={c.count === 0}
            onMouseEnter={() => {
              onHover(c);
            }}
            onMouseLeave={() => {
              onHover(null);
            }}
            onFocus={() => {
              onHover(c);
            }}
            onClick={() => onDayClick?.(c.date)}
            className={`block aspect-square w-full rounded-[2px] outline-1 -outline-offset-1 outline-black/5 enabled:cursor-pointer enabled:hover:ring-1 enabled:hover:ring-foreground/60 focus-visible:ring-2 focus-visible:ring-ring ${
              selectedDate === c.date ? "ring-2 ring-foreground" : "outline"
            }`}
            style={{ background: colors[levelOf(c.count)] }}
          />
        ),
      )}
    </>
  );
}
