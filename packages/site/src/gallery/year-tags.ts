import type { GalleryIndex, Photo } from "@gallery/shared";
import { DEFAULT_SORT, matchesFilters, UNKNOWN_YEAR, type YearFilter } from "./filters.ts";

export interface TagCount {
  name: string;
  count: number;
}

/** What the filter row offers as tags for the shown year (AC-8.78, AC-8.79). */
export interface TagChoices {
  /** Tags of the shown year with that year's counts, most used first; with every year shown, all tags. */
  own: readonly TagCount[];
  /** Tags no photo of the shown year has, with their counts over all years, in index.json order. */
  others: readonly TagCount[];
  /** False while the shown year's file is on its way or failed, so that year's counts are not known. */
  known: boolean;
}

/** Tags of one year's photos with their counts, in index.json's order: by count, ties by name. */
export function tagsOfYear(photos: readonly Photo[], year: YearFilter): TagCount[] {
  const counts = new Map<string, number>();
  for (const p of photos) {
    if (p.hidden || !matchesFilters(p, { tags: [], sort: DEFAULT_SORT, year })) continue;
    for (const tag of p.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || (a.name < b.name ? -1 : 1));
}

/**
 * The tags for the shown year, from the year file the wall loads anyway. A year without photos and
 * a year file that failed have no tags of their own, so every tag stays reachable as another one.
 */
export function tagChoices(
  index: Pick<GalleryIndex, "tags" | "years"> & Partial<Pick<GalleryIndex, "undatedCount">>,
  year: YearFilter | undefined,
  photos: readonly Photo[] | undefined,
  failed: boolean,
): TagChoices {
  if (year === undefined) return { own: index.tags, others: [], known: true };
  const hasPhotos = year === UNKNOWN_YEAR ? (index.undatedCount ?? 0) > 0 : index.years.some((y) => y.year === year && y.count > 0);
  const missing = photos === undefined && hasPhotos;
  if (missing && !failed) return { own: [], others: [], known: false };
  const own = tagsOfYear(photos ?? [], year);
  const names = new Set(own.map((x) => x.name));
  return { own, others: index.tags.filter((x) => !names.has(x.name)), known: !missing };
}
