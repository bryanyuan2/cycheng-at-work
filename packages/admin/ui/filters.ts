// Thumbnail wall filters: tags, year, no tags, hidden. Pure functions.

import type { Photo } from "@gallery/shared";

export interface Filters {
  /** Only this year (dated photos), "unknown" for photos without an EXIF date; null for every year. */
  year: number | "unknown" | null;
  /** Only photos carrying every one of these tags; empty for any tag. */
  tags: readonly string[];
  /** Only photos without tags. */
  untagged: boolean;
  /** Only hidden photos. */
  hidden: boolean;
}

export const NO_FILTERS: Filters = { year: null, tags: [], untagged: false, hidden: false };

export function matchesFilters(p: Photo, f: Filters): boolean {
  if (f.year === "unknown") {
    if (p.dateSource !== "file") return false;
  } else if (f.year !== null && (p.year !== f.year || p.dateSource === "file")) return false;
  if (!f.tags.every((tag) => p.tags.includes(tag))) return false;
  if (f.untagged && p.tags.length > 0) return false;
  if (f.hidden && !p.hidden) return false;
  return true;
}

/** Photos that pass the filters, keeping the given (canonical) order. */
export function applyFilters(photos: readonly Photo[], f: Filters): Photo[] {
  return photos.filter((p) => matchesFilters(p, f));
}

export interface YearCounts {
  /** Years of photos with a date, newest first, with their counts (hidden photos included). */
  years: { year: number; count: number }[];
  /** Photos whose date comes from the file (no EXIF date). */
  unknown: number;
}

/** Year counts over all photos, independent of the other filters. */
export function yearCountsOf(photos: readonly Photo[]): YearCounts {
  const byYear = new Map<number, number>();
  let unknown = 0;
  for (const p of photos) {
    // An undated photo (dateSource "file") has no year since W4.91.
    if (p.dateSource === "file" || p.year === undefined) unknown += 1;
    else byYear.set(p.year, (byYear.get(p.year) ?? 0) + 1);
  }
  const years = [...byYear].map(([year, count]) => ({ year, count })).sort((a, b) => b.year - a.year);
  return { years, unknown };
}
