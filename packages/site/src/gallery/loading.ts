import type { GalleryIndex, Photo, YearKey } from "@gallery/shared";
import type { GallerySnapshot } from "../data/store.ts";
import { UNKNOWN_YEAR, yearOfDay, type Filters } from "./filters.ts";

export type YearIndex = Pick<GalleryIndex, "years"> & Partial<Pick<GalleryIndex, "undatedCount">>;

/**
 * The year row's choices (AC-8.52), from index.json only: every year with at least one dated
 * public photo, newest first, with its count (`years` counts dated photos only since W4.91),
 * and the number of photos without an EXIF date (`undatedCount`).
 */
export function yearChoices(index: YearIndex): { years: { year: number; count: number }[]; unknown: number } {
  const years = index.years
    .filter((y) => y.count > 0)
    .map((y) => ({ year: y.year, count: y.count }))
    .sort((a, b) => b.year - a.year);
  return { years, unknown: index.undatedCount ?? 0 };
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

/** Below this viewport width the wall is one column (phones, `columnsForWidth`) and shows the smaller page. */
export const PHONE_MAX_WIDTH = 600;

/**
 * Photos the wall shows at first, and how many more each further step shows (AC-8.72): 30 on
 * phones, 60 from tablet width up (owner decision of 2026-12-25).
 */
export function wallPageSize(viewportWidth: number): number {
  return viewportWidth < PHONE_MAX_WIDTH ? 30 : 60;
}

export interface LoadPlan {
  /** "all": every needed year at once, in parallel; "progressive": one year at a time on scroll. */
  mode: "all" | "progressive";
  /** Needed year files in display order; "unknown" (photos-unknown.json) comes first. */
  years: YearKey[];
}

/**
 * Which year files the wall needs (AC-8.1, AC-8.53, AC-8.64). A year filter needs only that
 * year, and none when the year has no dated public photo; "unknown" needs only
 * photos-unknown.json, and nothing when undatedCount is 0. A tag filter or the "recently
 * added" sort needs every year file. Otherwise the files load one by one in the sort direction,
 * photos-unknown.json first because undated photos lead both date sorts (see `initialYears`).
 * A day filter (W4.8) is treated like its year.
 */
export function loadPlan(index: YearIndex, f: Filters): LoadPlan {
  const order = yearOrder(index, f.sort);
  const undated: YearKey[] = (index.undatedCount ?? 0) > 0 ? [UNKNOWN_YEAR] : [];
  const year = f.date !== undefined ? yearOfDay(f.date) : f.year;
  if (year === UNKNOWN_YEAR) return { mode: "all", years: undated };
  if (year !== undefined) {
    const dated = new Set(yearChoices(index).years.map((y) => y.year));
    return { mode: "all", years: order.filter((y) => y === year && dated.has(y)) };
  }
  const needsAll = f.tags.length > 0 || f.sort === "added";
  return { mode: needsAll ? "all" : "progressive", years: [...undated, ...order] };
}

/**
 * The files to request on the first load: every file of an "all" plan; for a progressive plan
 * photos-unknown.json (when needed) together with the first year file, in parallel (AC-8.1).
 */
export function initialYears(plan: LoadPlan): YearKey[] {
  if (plan.mode === "all") return plan.years;
  const firstYear = plan.years.findIndex((y) => y !== UNKNOWN_YEAR);
  return plan.years.slice(0, firstYear === -1 ? plan.years.length : firstYear + 1);
}

/** In progressive mode: the first needed year not loaded yet, which "Load more" loads next when it needs more photos. */
export function nextYearToLoad(plan: LoadPlan, loaded: ReadonlyMap<YearKey, unknown>): YearKey | undefined {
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
export function planComplete(plan: LoadPlan, loaded: ReadonlyMap<YearKey, unknown>): boolean {
  return plan.years.every((y) => loaded.has(y));
}
