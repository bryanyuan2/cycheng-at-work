// Thumbnail wall filters: tags, year, filing status, hidden. Pure functions.

import type { Photo } from "@gallery/shared";

/** A photo is filed when it has at least one tag; its year never counts (W4.92). */
export type Filing = "unfiled" | "filed";

export function isFiled(p: Photo): boolean {
  return p.tags.length > 0;
}

export interface Filters {
  /** Only this year (dated photos), "unknown" for photos without an EXIF date; null for every year. */
  year: number | "unknown" | null;
  /** Only photos carrying every one of these tags; empty for any tag. */
  tags: readonly string[];
  /** Only unfiled photos (no tag) or only filed ones (at least one tag); null for both (W4.92). */
  filing: Filing | null;
  /** Only hidden photos. */
  hidden: boolean;
}

export const NO_FILTERS: Filters = { year: null, tags: [], filing: null, hidden: false };

export function hasFilters(f: Filters): boolean {
  return f.year !== null || f.tags.length > 0 || f.filing !== null || f.hidden;
}

export function matchesFilters(p: Photo, f: Filters): boolean {
  if (f.year === "unknown") {
    if (p.dateSource !== "file") return false;
  } else if (f.year !== null && (p.year !== f.year || p.dateSource === "file")) return false;
  if (!f.tags.every((tag) => p.tags.includes(tag))) return false;
  if (f.filing !== null && isFiled(p) !== (f.filing === "filed")) return false;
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

export interface FilingCounts {
  filed: number;
  unfiled: number;
}

/** Filed and unfiled counts over all photos (hidden included), independent of the filters. */
export function filingCountsOf(photos: readonly Photo[]): FilingCounts {
  let filed = 0;
  for (const p of photos) if (isFiled(p)) filed += 1;
  return { filed, unfiled: photos.length - filed };
}
