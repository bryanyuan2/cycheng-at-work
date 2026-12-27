// Thumbnail wall filters: the "To do" entries, which combine, and one label. Pure functions.

import type { Photo } from "@gallery/shared";

/** A photo is filed when it has at least one tag; its year never counts (W4.92). */
export function isFiled(p: Photo): boolean {
  return p.tags.length > 0;
}

/** A sidebar entry outside "To do". */
export type Label =
  | { kind: "filed" }
  | { kind: "hidden" }
  | { kind: "tag"; tag: string }
  /** Dated photos of this year only. */
  | { kind: "year"; year: number };

/** An entry of the "To do" group: photos with no tag, photos without an EXIF date. */
export type Todo = "unfiled" | "unknownYear";

export interface Filters {
  /** Several can be on at once; photos meet all of them. */
  todo: readonly Todo[];
  /** At most one label at a time (owner decision, 2026-12-27); it combines with `todo`. */
  label: Label | null;
}

export const NO_FILTERS: Filters = { todo: [], label: null };

/** On when the tool opens: what is left to organize (owner decision, 2026-12-27). */
export const INITIAL_FILTERS: Filters = { todo: ["unfiled"], label: null };

export function hasFilters(f: Filters): boolean {
  return f.todo.length > 0 || f.label !== null;
}

export function isLabel(f: Filters, label: Label): boolean {
  const on = f.label;
  if (on === null || on.kind !== label.kind) return false;
  if (on.kind === "tag" && label.kind === "tag") return on.tag === label.tag;
  if (on.kind === "year" && label.kind === "year") return on.year === label.year;
  return true;
}

/** No photo can meet both: an unfiled photo has no tag, and an undated one no year. */
function excludes(todo: Todo, label: Label): boolean {
  return todo === "unfiled" ? label.kind === "tag" || label.kind === "filed" : label.kind === "year";
}

/** Chooses a label in place of the one before, or clears it when it was chosen already. */
export function toggleLabel(f: Filters, label: Label): Filters {
  if (isLabel(f, label)) return { ...f, label: null };
  return { todo: f.todo.filter((x) => !excludes(x, label)), label };
}

/** Turns a "To do" entry on or off, keeping the others. */
export function toggleTodo(f: Filters, todo: Todo): Filters {
  if (f.todo.includes(todo)) return { ...f, todo: f.todo.filter((x) => x !== todo) };
  return { todo: [...f.todo, todo], label: f.label !== null && excludes(todo, f.label) ? null : f.label };
}

function matchesLabel(p: Photo, label: Label): boolean {
  switch (label.kind) {
    case "filed":
      return isFiled(p);
    case "hidden":
      return p.hidden;
    case "tag":
      return p.tags.includes(label.tag);
    case "year":
      return p.year === label.year && p.dateSource !== "file";
  }
}

export function matchesFilters(p: Photo, f: Filters): boolean {
  if (f.todo.includes("unfiled") && isFiled(p)) return false;
  if (f.todo.includes("unknownYear") && p.dateSource !== "file") return false;
  return f.label === null || matchesLabel(p, f.label);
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
