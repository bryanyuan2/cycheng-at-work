// Deterministic JSON output: object keys sorted, array order fixed per document type,
// so unchanged data always serializes to identical bytes and git diffs stay clean.

import type { z } from "zod";
import {
  aliasesSchema,
  commonTagsSchema,
  configSchema,
  galleryIndexSchema,
  photosFileSchema,
  photosFileSchemaFor,
  syncStateSchema,
  UNKNOWN_YEAR,
  type Aliases,
  type CommonTags,
  type DateSource,
  type Photo,
  type YearKey,
} from "./schemas.ts";
import { compareStrings } from "./tags.ts";
import { compareTakenAt, deriveYear } from "./time.ts";

function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeysDeep);
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(value).sort(compareStrings)) {
      const v = (value as Record<string, unknown>)[k];
      if (v !== undefined) out[k] = sortKeysDeep(v);
    }
    return out;
  }
  return value;
}

/**
 * Serializes JSON with object keys sorted by code unit at every level, 2-space indent and
 * a trailing newline. Array order is preserved; callers fix it first (see canonicalize*).
 */
export function stableStringify(value: unknown): string {
  return `${JSON.stringify(sortKeysDeep(value), null, 2)}\n`;
}

/** Single-line variant of stableStringify (no indent, no trailing newline), e.g. for JSONL. */
export function stableStringifyLine(value: unknown): string {
  return JSON.stringify(sortKeysDeep(value));
}

/** Photo order: local takenAt ascending, then id. */
export function comparePhotos(a: Pick<Photo, "takenAt" | "id">, b: Pick<Photo, "takenAt" | "id">): number {
  return compareTakenAt(a.takenAt, b.takenAt) || compareStrings(a.id, b.id);
}

/** Returns a new array sorted by local takenAt (offsets ignored), ties broken by id. */
export function sortPhotos<T extends Pick<Photo, "takenAt" | "id">>(photos: readonly T[]): T[] {
  return [...photos].sort(comparePhotos);
}

/** Tags sorted; other arrays inside a photo have no free order. */
export function canonicalizePhoto(photo: Photo): Photo {
  return { ...photo, tags: [...photo.tags].sort(compareStrings) };
}

export function canonicalizePhotos(photos: readonly Photo[]): Photo[] {
  return sortPhotos(photos.map(canonicalizePhoto));
}

/** Alias lists sorted; canonical keys are sorted by stableStringify. */
export function canonicalizeAliases(aliases: Aliases): Aliases {
  const out: Aliases = {};
  for (const [k, v] of Object.entries(aliases)) out[k] = [...v].sort(compareStrings);
  return out;
}

/** Common tags sorted by name. */
export function canonicalizeCommonTags(tags: CommonTags): CommonTags {
  return [...tags].sort(compareStrings);
}

/** A JSON file type: its schema and how to put its arrays into canonical order. */
export interface JsonDocument<S extends z.ZodType = z.ZodType> {
  schema: S;
  canonicalize: (value: z.output<S>) => z.output<S>;
}

const identity = <T>(v: T): T => v;

export const photosDocument: JsonDocument<typeof photosFileSchema> = {
  schema: photosFileSchema,
  canonicalize: canonicalizePhotos,
};

/** photos-<year>.json (or photos-unknown.json for UNKNOWN_YEAR), additionally checking every record's year. */
export function photosDocumentFor(year: YearKey): JsonDocument<ReturnType<typeof photosFileSchemaFor>> {
  return { schema: photosFileSchemaFor(year), canonicalize: canonicalizePhotos };
}

/** Array order is preserved: featuredTags order is meaningful. */
export const configDocument: JsonDocument<typeof configSchema> = { schema: configSchema, canonicalize: identity };

export const aliasesDocument: JsonDocument<typeof aliasesSchema> = {
  schema: aliasesSchema,
  canonicalize: canonicalizeAliases,
};

/** data/common-tags.json: stored sorted by name, so input order never changes the bytes. */
export const commonTagsDocument: JsonDocument<typeof commonTagsSchema> = {
  schema: commonTagsSchema,
  canonicalize: canonicalizeCommonTags,
};

/** buildIndex() already emits canonical order; featuredTags order is meaningful. */
export const indexDocument: JsonDocument<typeof galleryIndexSchema> = {
  schema: galleryIndexSchema,
  canonicalize: identity,
};

export const syncStateDocument: JsonDocument<typeof syncStateSchema> = {
  schema: syncStateSchema,
  canonicalize: identity,
};

/** File name of the per-year photo file, e.g. photos-2024.json, or photos-unknown.json for UNKNOWN_YEAR. */
export function photosFileName(year: YearKey): string {
  return `photos-${String(year)}.json`;
}

/** Year key encoded in a photos-YYYY.json or photos-unknown.json file name, or undefined for other names. */
export function yearFromPhotosFileName(fileName: string): YearKey | undefined {
  if (fileName === photosFileName(UNKNOWN_YEAR)) return UNKNOWN_YEAR;
  const m = /^photos-(\d{4})\.json$/.exec(fileName);
  return m ? Number(m[1]) : undefined;
}

/** The year key of a photo record: its year, or UNKNOWN_YEAR when it has none. */
export function photoYearKey(photo: Pick<Photo, "year">): YearKey {
  return photo.year ?? UNKNOWN_YEAR;
}

/** The `year` a record with this takenAt and dateSource must carry: none for "file" (W4.91). */
export function yearFor(takenAt: string, dateSource: DateSource): number | undefined {
  return dateSource === "file" ? undefined : deriveYear(takenAt);
}

/**
 * Returns the record with `year` set from takenAt and dateSource (removed for "file"), so a
 * changed date or dateSource always lands in the right file.
 */
export function withDerivedYear<T extends Pick<Photo, "takenAt" | "dateSource" | "year">>(photo: T): T {
  const out = { ...photo };
  const year = yearFor(photo.takenAt, photo.dateSource);
  if (year === undefined) delete out.year;
  else out.year = year;
  return out;
}

/** Year keys in file order: years ascending, UNKNOWN_YEAR last. */
export function compareYearKeys(a: YearKey, b: YearKey): number {
  if (a === b) return 0;
  if (a === UNKNOWN_YEAR) return 1;
  if (b === UNKNOWN_YEAR) return -1;
  return a - b;
}

/** Groups photos by year key (ascending years, UNKNOWN_YEAR last), each group in canonical order. */
export function groupPhotosByYear(photos: readonly Photo[]): Map<YearKey, Photo[]> {
  const groups = new Map<YearKey, Photo[]>();
  for (const p of photos) {
    const key = photoYearKey(p);
    const g = groups.get(key);
    if (g) g.push(p);
    else groups.set(key, [p]);
  }
  return new Map([...groups].sort(([a], [b]) => compareYearKeys(a, b)).map(([y, g]) => [y, canonicalizePhotos(g)]));
}
