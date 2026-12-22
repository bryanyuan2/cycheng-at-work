// Thumbnail wall filters: tags, year, no tags, hidden. Pure functions.

import type { Photo } from "@gallery/shared";

export interface Filters {
  /** Only this year; null for every year. */
  year: number | null;
  /** Only photos carrying every one of these tags; empty for any tag. */
  tags: readonly string[];
  /** Only photos without tags. */
  untagged: boolean;
  /** Only hidden photos. */
  hidden: boolean;
}

export const NO_FILTERS: Filters = { year: null, tags: [], untagged: false, hidden: false };

export function matchesFilters(p: Photo, f: Filters): boolean {
  if (f.year !== null && p.year !== f.year) return false;
  if (!f.tags.every((tag) => p.tags.includes(tag))) return false;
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

/** Whether a panel filter (year, no tags, hidden) is set; the tag bar shows its own state. */
export function hasPanelFilters(f: Filters): boolean {
  return f.year !== null || f.untagged || f.hidden;
}
