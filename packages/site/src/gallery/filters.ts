import { compareTakenAt, type Photo } from "@gallery/shared";

/** Sort options in menu order; the default is DEFAULT_SORT. */
export const SORTS = ["added", "newest", "oldest"] as const;
export type SortKey = (typeof SORTS)[number];

/** The `year` value meaning "photos without an EXIF date" (`dateSource` "file"). */
export const UNKNOWN_YEAR = "unknown";
export type YearFilter = number | typeof UNKNOWN_YEAR;
/** The `year` value meaning every year; a URL without `year` means the default year (AC-8.68). */
export const ALL_YEARS = "all";

/** The wall's filter state; it lives in the URL so it can be shared and survives a reload. */
export interface Filters {
  tags: string[];
  sort: SortKey;
  /** A year taken (dated photos only), or "unknown" for photos without an EXIF date (W4.6). */
  year?: YearFilter;
  /** A day taken (`YYYY-MM-DD`) chosen in the photo calendar (W4.8); `year` then always holds its year. */
  date?: string;
  /** `year=all`: every year, instead of the default year (owner decision of 2026-12-25). */
  allYears?: true;
}

/**
 * The default sort; it is left out of the URL, so a URL without `sort` means date taken, newest
 * first (owner decision of 2026-12-25; "added" was the default from W4.2).
 */
export const DEFAULT_SORT: SortKey = "newest";

export const DEFAULT_FILTERS: Filters = { tags: [], sort: DEFAULT_SORT };

/** URL parameter names. One tag is selected at a time (owner decision of 2026-12-25). */
const P = { tag: "tag", sort: "sort", year: "year", date: "date" } as const;
/** Parameters of filters that no longer exist (W4.7); dropped on the next filter change, not kept as foreign ones. */
const LEGACY_PARAMS = ["camera", "lens", "license"] as const;
const FILTER_PARAMS: readonly string[] = [...Object.values(P), ...LEGACY_PARAMS];

export function isSort(v: string | null): v is SortKey {
  return v !== null && (SORTS as readonly string[]).includes(v);
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** True for a real calendar day `YYYY-MM-DD`: the shape, plus a UTC round trip (`2025-02-30` fails). */
export function isCalendarDay(value: string | null | undefined): value is string {
  if (typeof value !== "string" || !DAY.test(value)) return false;
  const ms = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === value;
}

/** The year of a `YYYY-MM-DD` day. */
export function yearOfDay(date: string): number {
  return Number(date.slice(0, 4));
}

export function parseFilters(search: string | URLSearchParams): Filters {
  const params = typeof search === "string" ? new URLSearchParams(search) : search;
  // One tag at a time: a URL with several (shared before 2026-12-25) keeps the first alphabetically.
  const tags = params.getAll(P.tag).filter((t) => t !== "").sort().slice(0, 1);
  const sort = params.get(P.sort);
  const year = params.get(P.year);
  const f: Filters = { tags, sort: isSort(sort) ? sort : DEFAULT_SORT };
  if (year !== null && /^\d{4}$/.test(year)) f.year = Number(year);
  else if (year === UNKNOWN_YEAR) f.year = UNKNOWN_YEAR;
  else if (year === ALL_YEARS) f.allYears = true;
  // A valid day brings its own year, replacing a missing, different or "unknown" one (AC-8.58).
  const date = params.get(P.date);
  if (isCalendarDay(date)) {
    f.date = date;
    f.year = yearOfDay(date);
    delete f.allYears;
  }
  return f;
}

/** Writes the filters into URL parameters, keeping any other parameter (for example `lang`). */
export function serializeFilters(f: Filters, keep: URLSearchParams = new URLSearchParams()): URLSearchParams {
  const out = new URLSearchParams();
  for (const [k, v] of keep) if (!FILTER_PARAMS.includes(k)) out.append(k, v);
  for (const t of [...new Set(f.tags)].sort()) out.append(P.tag, t);
  if (f.sort !== DEFAULT_SORT) out.set(P.sort, f.sort);
  if (f.year !== undefined) out.set(P.year, String(f.year));
  else if (f.allYears) out.set(P.year, ALL_YEARS);
  if (f.date !== undefined) out.set(P.date, f.date);
  return out;
}

/**
 * The year a wall URL without `year` shows (AC-8.68, owner decision of 2026-12-25): the current
 * local year when it has a dated public photo, else the newest year that has one, else none.
 */
export function defaultYear(index: { years: readonly { year: number; count: number }[] }, today: Date): number | undefined {
  const years = index.years.filter((y) => y.count > 0).map((y) => y.year);
  const current = today.getFullYear();
  if (years.includes(current)) return current;
  return years.length > 0 ? Math.max(...years) : undefined;
}

/** The filters the wall shows: a missing `year` (not `year=all`, not a day) becomes the default year. */
export function resolveYear(f: Filters, fallback: number | undefined): Filters {
  if (f.year !== undefined || f.allYears || fallback === undefined) return f;
  return { ...f, year: fallback };
}

/** The filters to write for a shown state: the default year is left out, no year is `year=all`. */
export function urlFilters(f: Filters, fallback: number | undefined): Filters {
  const out: Filters = { ...f };
  delete out.allYears;
  if (out.year === undefined) {
    if (fallback !== undefined) out.allYears = true;
  } else if (out.year === fallback && out.date === undefined) delete out.year;
  return out;
}

/** True when any condition narrows the result (the sort alone does not). */
export function hasActiveFilters(f: Filters): boolean {
  return f.tags.length > 0 || f.year !== undefined || f.date !== undefined;
}

/** Drops every condition but keeps the sort. */
export function clearFilters(f: Filters): Filters {
  return { tags: [], sort: f.sort };
}

export function matchesFilters(p: Photo, f: Filters): boolean {
  if (f.year === UNKNOWN_YEAR) {
    if (p.dateSource !== "file") return false;
  } else if (f.year !== undefined && (p.year !== f.year || p.dateSource === "file")) return false;
  if (f.date !== undefined && (p.dateSource === "file" || !p.takenAt.startsWith(f.date))) return false;
  for (const t of f.tags) if (!p.tags.includes(t)) return false;
  return true;
}

function cmp(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

interface SortKeys {
  /** takenAt without its offset: wall-clock time, comparable as a string. */
  wall: string;
  /** uploadedAt in milliseconds, or undefined when missing or invalid. */
  uploaded: number | undefined;
}

// Sort keys are computed once per record, so 20 filter changes over 5000 photos stay fast (AC-8.2).
const keyCache = new WeakMap<Photo, SortKeys>();
const OFFSET = /(?:Z|[+-]\d{2}:\d{2})$/;

function keysOf(p: Photo): SortKeys {
  let k = keyCache.get(p);
  if (!k) {
    const raw: unknown = p.uploadedAt;
    const ms = typeof raw === "string" ? Date.parse(raw) : Number.NaN;
    k = { wall: p.takenAt.replace(OFFSET, ""), uploaded: Number.isNaN(ms) ? undefined : ms };
    keyCache.set(p, k);
  }
  return k;
}

function compareWall(a: Photo, b: Photo): number {
  const ka = keysOf(a).wall;
  const kb = keysOf(b).wall;
  // Same wall-clock text can still differ in form (for example a fraction); fall back to the shared rule.
  return ka === kb ? 0 : ka.length === kb.length ? cmp(ka, kb) : compareTakenAt(a.takenAt, b.takenAt);
}

const byTakenAtNewest = (a: Photo, b: Photo) => compareWall(b, a) || cmp(a.id, b.id);

/** Undated photos (`dateSource` "file") lead both date sorts (W4.91, AC-8.64). */
function undatedFirst(a: Photo, b: Photo): number {
  const ua = a.dateSource === "file";
  const ub = b.dateSource === "file";
  return ua === ub ? 0 : ua ? -1 : 1;
}

const newest = (a: Photo, b: Photo) => undatedFirst(a, b) || byTakenAtNewest(a, b);
const oldest = (a: Photo, b: Photo) => undatedFirst(a, b) || compareWall(a, b) || cmp(a.id, b.id);

/** Milliseconds of uploadedAt, or undefined when missing or invalid (such records sort last). */
function uploadedMs(p: Photo): number | undefined {
  return keysOf(p).uploaded;
}

function recentlyAdded(a: Photo, b: Photo): number {
  const ua = uploadedMs(a);
  const ub = uploadedMs(b);
  if (ua !== ub) {
    if (ua === undefined) return 1;
    if (ub === undefined) return -1;
    return ub - ua;
  }
  // Ties by takenAt newest first, undated photos included (AC-8.31 is unchanged by W4.91).
  return byTakenAtNewest(a, b);
}

export const COMPARATORS: Record<SortKey, (a: Photo, b: Photo) => number> = { newest, oldest, added: recentlyAdded };

/** The wall's result: matching photos in the chosen order. Pure, so it is unit tested and timed. */
export function applyFilters(photos: readonly Photo[], f: Filters): Photo[] {
  return photos.filter((p) => matchesFilters(p, f)).sort(COMPARATORS[f.sort]);
}
