import { photoYearKey, type GalleryIndex, type Photo, type YearKey } from "@gallery/shared";
import type { GallerySnapshot } from "../data/store.ts";
import { applyFilters, DEFAULT_FILTERS, matchesFilters, type Filters, type SortKey } from "../gallery/filters.ts";
import { loadPlan, nextYearToLoad, planComplete, shownPhotos } from "../gallery/loading.ts";

/** Where a photo stands among the photos it is browsed with (AC-8.81). */
export interface PhotoPlace {
  prev: Photo | undefined;
  next: Photo | undefined;
  /** Counted from 1; undefined when the loaded files do not tell. */
  position: { at: number; total: number } | undefined;
  /** The photo ends the loaded run and more follow: the year file to load for "next". */
  nextYear: YearKey | undefined;
}

type Loaded = Pick<GallerySnapshot, "years">;

function neighbours(list: readonly Photo[], id: string) {
  const at = list.findIndex((p) => p.id === id);
  return { at, prev: at > 0 ? list[at - 1] : undefined, next: at >= 0 ? list[at + 1] : undefined };
}

/** Among the photos of its own year file: a photo opened directly, or one the wall's filters leave out. */
function placeInYear(photo: Photo, sort: SortKey, snapshot: Loaded): PhotoPlace {
  const list = applyFilters(snapshot.years.get(photoYearKey(photo)) ?? [], { ...DEFAULT_FILTERS, sort });
  const { at, prev, next } = neighbours(list, photo.id);
  return { prev, next, position: at >= 0 ? { at: at + 1, total: list.length } : undefined, nextYear: undefined };
}

/**
 * The photo's place in the wall's result. `wall` holds the filters the wall showed, with the
 * default year filled in; undefined for a photo opened directly.
 */
export function photoPlace(photo: Photo, wall: Filters | undefined, index: Pick<GalleryIndex, "years" | "undatedCount">, snapshot: Loaded): PhotoPlace {
  if (!wall || !matchesFilters(photo, wall)) return placeInYear(photo, wall?.sort ?? DEFAULT_FILTERS.sort, snapshot);
  const plan = loadPlan(index, wall);
  const run = applyFilters(shownPhotos(plan, snapshot), wall);
  const { at, prev, next } = neighbours(run, photo.id);
  if (at < 0) {
    // A file before the photo is missing (a reload with all years): its neighbours are known, its position is not.
    const loaded = neighbours(applyFilters([...snapshot.years.values()].flat(), wall), photo.id);
    return { prev: loaded.prev, next: loaded.next, position: undefined, nextYear: undefined };
  }
  if (planComplete(plan, snapshot.years)) return { prev, next, position: { at: at + 1, total: run.length }, nextYear: undefined };
  if (plan.mode === "all") return { prev, next, position: undefined, nextYear: undefined };
  const total = index.years.reduce((n, y) => n + y.count, index.undatedCount);
  return { prev, next, position: { at: at + 1, total }, nextYear: next ? undefined : nextYearToLoad(plan, snapshot.years) };
}

/** Every public dated photo of the photo's day, the photo included; empty for an undated photo (AC-8.83). */
export function sameDayPhotos(photo: Photo, sort: SortKey, snapshot: Loaded): Photo[] {
  if (photo.dateSource === "file") return [];
  const file = (snapshot.years.get(photoYearKey(photo)) ?? []).filter((p) => !p.hidden);
  return applyFilters(file, { tags: [], sort: sort === "oldest" ? "oldest" : "newest", date: photo.takenAt.slice(0, 10) });
}
