import type { GalleryIndex, Photo } from "@gallery/shared";
import type { GallerySnapshot } from "../data/store.ts";
import { UNKNOWN_YEAR, yearOfDay, type Filters } from "./filters.ts";

type YearIndex = Pick<GalleryIndex, "years"> & Partial<Pick<GalleryIndex, "undatedYears">>;

/**
 * The year row's choices (AC-8.52), from index.json only: every year with at least one dated
 * public photo, newest first, with its dated count (the year's count minus its undatedYears
 * count), and the total of photos without an EXIF date.
 */
export function yearChoices(index: YearIndex): { years: { year: number; count: number }[]; unknown: number } {
  const undated = new Map((index.undatedYears ?? []).map((u) => [u.year, u.count]));
  const years = index.years
    .map((y) => ({ year: y.year, count: y.count - (undated.get(y.year) ?? 0) }))
    .filter((y) => y.count > 0)
    .sort((a, b) => b.year - a.year);
  const unknown = [...undated.values()].reduce((sum, c) => sum + c, 0);
  return { years, unknown };
}

/**
 * The choices with the chosen year (AC-8.52, AC-8.53): a `year=<YYYY>` that has no chip (no
 * dated public photo in index.json) gets one with count 0, in its place newest first, for as
 * long as it is chosen.
 */
export function yearChoicesWith(index: YearIndex, selected: Filters["year"]): ReturnType<typeof yearChoices> {
  const choices = yearChoices(index);
  if (typeof selected !== "number" || choices.years.some((y) => y.year === selected)) return choices;
  const years = [...choices.years, { year: selected, count: 0 }].sort((a, b) => b.year - a.year);
  return { years, unknown: choices.unknown };
}

/** Years with public photos, in the direction of the sort (oldest first only for "oldest"). */
export function yearOrder(index: Pick<GalleryIndex, "years">, sort: Filters["sort"]): number[] {
  const years = index.years.filter((y) => y.count > 0).map((y) => y.year);
  return years.sort((a, b) => (sort === "oldest" ? a - b : b - a));
}

export interface LoadPlan {
  /** "all": every needed year at once, in parallel; "progressive": one year at a time on scroll. */
  mode: "all" | "progressive";
  /** Needed years in display order. */
  years: number[];
}

/**
 * Which years the wall needs (AC-8.1, AC-8.53). A year filter needs only that year, and none
 * when the year has no dated public photo; "unknown" needs only the years listed in
 * undatedYears, in parallel. A tag filter or the "recently added" sort needs every year. Otherwise years
 * load one by one in the sort direction. A day filter (W4.8) is treated like its year.
 */
export function loadPlan(index: YearIndex, f: Filters): LoadPlan {
  const order = yearOrder(index, f.sort);
  const year = f.date !== undefined ? yearOfDay(f.date) : f.year;
  if (year === UNKNOWN_YEAR) {
    const undated = new Set((index.undatedYears ?? []).filter((u) => u.count > 0).map((u) => u.year));
    return { mode: "all", years: order.filter((y) => undated.has(y)) };
  }
  if (year !== undefined) {
    const dated = new Set(yearChoices(index).years.map((y) => y.year));
    return { mode: "all", years: order.filter((y) => y === year && dated.has(y)) };
  }
  const needsAll = f.tags.length > 0 || f.sort === "added";
  return { mode: needsAll ? "all" : "progressive", years: order };
}

/** In progressive mode: the first needed year not loaded yet, which the scroll sentinel loads next. */
export function nextYearToLoad(plan: LoadPlan, loaded: ReadonlyMap<number, unknown>): number | undefined {
  return plan.years.find((y) => !loaded.has(y));
}

/**
 * Photos the wall can show now. Progressive mode shows only the leading run of loaded years
 * so no gap appears in the middle; "all" mode shows whatever has arrived.
 */
export function shownPhotos(plan: LoadPlan, snapshot: Pick<GallerySnapshot, "years">): Photo[] {
  const out: Photo[] = [];
  for (const y of plan.years) {
    const photos = snapshot.years.get(y);
    if (!photos) {
      if (plan.mode === "progressive") break;
      continue;
    }
    out.push(...photos);
  }
  return out;
}

/** True when every needed year has loaded (counts and the empty state are final). */
export function planComplete(plan: LoadPlan, loaded: ReadonlyMap<number, unknown>): boolean {
  return plan.years.every((y) => loaded.has(y));
}
