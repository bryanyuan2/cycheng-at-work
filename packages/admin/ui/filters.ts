// Thumbnail wall filters: year, tag, no tags, hidden. Pure functions.

import type { Photo } from "@gallery/shared";

export interface Filters {
  /** Only this year; null for every year. */
  year: number | null;
  /** Only photos carrying this tag; null for any tag. */
  tag: string | null;
  /** Only photos without tags. */
  untagged: boolean;
  /** Only hidden photos. */
  hidden: boolean;
}

export const NO_FILTERS: Filters = { year: null, tag: null, untagged: false, hidden: false };

export function matchesFilters(p: Photo, f: Filters): boolean {
  if (f.year !== null && p.year !== f.year) return false;
  if (f.tag !== null && !p.tags.includes(f.tag)) return false;
  if (f.untagged && p.tags.length > 0) return false;
  if (f.hidden && !p.hidden) return false;
  return true;
}

/** Photos that pass the filters, keeping the given (canonical) order. */
export function applyFilters(photos: readonly Photo[], f: Filters): Photo[] {
  return photos.filter((p) => matchesFilters(p, f));
}

/** Years present in the data, newest first. */
export function yearsOf(photos: readonly Photo[]): number[] {
  return [...new Set(photos.map((p) => p.year))].sort((a, b) => b - a);
}
