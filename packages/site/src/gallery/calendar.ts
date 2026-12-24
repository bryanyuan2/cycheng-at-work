import type { GalleryIndex, Photo } from "@gallery/shared";
import { yearOfDay, type Filters } from "./filters.ts";
import { yearChoices, yearChoicesWith } from "./loading.ts";

/**
 * Pure helpers of the photo calendar (FR-8.1, W4.8): photos per day of one year, the week
 * grid, the color levels and the shown year. All date arithmetic is in UTC, so no time zone
 * shifts a day.
 */

const DAY_MS = 86_400_000;
const WEEK_MS = 7 * DAY_MS;

/** A `YYYY-MM-DD` day and its number of dated public photos. */
export interface DayCell {
  date: string;
  count: number;
}

/**
 * Dated public photos per day of `year`, keyed `YYYY-MM-DD` (the first 10 characters of
 * `takenAt`, the local date where the photo was taken; any offset is ignored). Hidden photos,
 * photos without an EXIF date (`dateSource` "file") and photos of other years are not counted.
 */
export function dayCounts(photos: readonly Photo[], year: number): Map<string, number> {
  const counts = new Map<string, number>();
  for (const p of photos) {
    if (p.hidden || p.dateSource === "file") continue;
    const date = p.takenAt.slice(0, 10);
    if (yearOfDay(date) !== year) continue;
    counts.set(date, (counts.get(date) ?? 0) + 1);
  }
  return counts;
}

const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Start (UTC ms) of the Sunday-first week holding 1 January of `year`. */
function firstWeekStart(year: number): number {
  const first = Date.UTC(year, 0, 1);
  return first - new Date(first).getUTCDay() * DAY_MS;
}

/**
 * The year's week columns, Sunday first (index 0) to Saturday (index 6). Days outside the year
 * are null, so the first and last columns may be partial.
 */
export function buildWeeks(year: number, counts: ReadonlyMap<string, number>): (DayCell | null)[][] {
  const first = Date.UTC(year, 0, 1);
  const last = Date.UTC(year, 11, 31);
  const weeks: (DayCell | null)[][] = [];
  for (let start = firstWeekStart(year); start <= last; start += WEEK_MS) {
    const week: (DayCell | null)[] = [];
    for (let d = 0; d < 7; d++) {
      const day = start + d * DAY_MS;
      if (day < first || day > last) week.push(null);
      else {
        const date = isoDay(day);
        week.push({ date, count: counts.get(date) ?? 0 });
      }
    }
    weeks.push(week);
  }
  return weeks;
}

/** The week column holding the 1st of each month (0 = January), in month order. */
export function monthColumns(year: number): number[] {
  const start = firstWeekStart(year);
  return Array.from({ length: 12 }, (_, m) => Math.floor((Date.UTC(year, m, 1) - start) / WEEK_MS));
}

/** Lower bound of photos per day for levels 1 to 4; fixed, so a color means the same in every year. */
export const LEVEL_THRESHOLDS = [1, 2, 4, 10] as const;
export const LEVELS = [0, 1, 2, 3, 4] as const;
export type Level = (typeof LEVELS)[number];

/** Level of a day's count: 0; 1; 2 to 3; 4 to 9; 10 and above. */
export function levelOf(count: number): Level {
  if (count >= 10) return 4;
  if (count >= 4) return 3;
  if (count >= 2) return 2;
  if (count >= 1) return 1;
  return 0;
}

/** The design token of a level; the colors live only in the ui package's tokens.css (AC-12.2). */
export function levelVar(level: Level): string {
  return `var(--calendar-level-${String(level)})`;
}

type YearIndex = Pick<GalleryIndex, "years"> & Partial<Pick<GalleryIndex, "undatedCount">>;

/**
 * The year the calendar shows (AC-8.57): the day filter's year, else the chosen `year=<YYYY>`,
 * else (all years, or "unknown") the newest year with a dated public photo; undefined when
 * there is none.
 */
export function calendarYear(filters: Pick<Filters, "year" | "date">, index: YearIndex): number | undefined {
  if (filters.date !== undefined) return yearOfDay(filters.date);
  if (typeof filters.year === "number") return filters.year;
  return yearChoices(index).years[0]?.year;
}

/**
 * The year menu's choices with their dated counts (the year chips' counts), newest first:
 * every year with a dated public photo, plus the shown year in its place when it has none.
 */
export function calendarYears(index: YearIndex, shown: number | undefined): { year: number; count: number }[] {
  return yearChoicesWith(index, shown).years;
}
