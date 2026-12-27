// Pure edit operations on EditorData. Each returns a new state, or the same object when nothing changed.
// Browser-safe: used by the UI store and by tests.

import {
  aliasesSchema,
  commonTagsDocument,
  isTakenAt,
  LICENSES,
  normalizeTag,
  normalizeTags,
  resolveTag,
  stableStringify,
  withDerivedYear,
} from "@gallery/shared";
import type { Aliases, LatLng, License, Photo } from "@gallery/shared";
import type { EditorData } from "./editor-data.ts";
import { EditError } from "./errors.ts";

/** One undoable step: a pure function from state to state. */
export type Edit = (data: EditorData) => EditorData;

function samePhoto(a: Photo, b: Photo): boolean {
  return a === b || stableStringify(a) === stableStringify(b);
}

/** Length of the YYYY-MM-DD part of a `takenAt`. */
const DATE_LENGTH = 10;

/** Applies `fn` to the given photos; photos it leaves equal keep their identity. */
function updatePhotos(data: EditorData, ids: readonly string[], fn: (p: Photo) => Photo): EditorData {
  let photos: Record<string, Photo> | undefined;
  for (const id of new Set(ids)) {
    const p = data.photos[id];
    if (!p) throw new EditError("unknown-photo", `unknown photo ${id}`);
    const next = fn(p);
    if (!samePhoto(p, next)) {
      photos ??= { ...data.photos };
      photos[id] = next;
    }
  }
  return photos ? { ...data, photos } : data;
}

function updateAllPhotos(data: EditorData, fn: (p: Photo) => Photo): EditorData {
  return updatePhotos(data, Object.keys(data.photos), fn);
}

/** Normalizes user input to canonical tags (aliases resolved); blank input is an error. */
function resolveInputTags(tags: readonly string[], aliases: Aliases): string[] {
  return tags.map((t) => {
    const resolved = resolveTag(t, aliases);
    if (resolved === "") throw new EditError("empty-tag", "tag is blank");
    return resolved;
  });
}

function withTags(p: Photo, tags: readonly string[], aliases: Aliases): Photo {
  return { ...p, tags: normalizeTags(tags, aliases) };
}

function withoutKey(aliases: Aliases, key: string): Aliases {
  return Object.fromEntries(Object.entries(aliases).filter(([k]) => k !== key));
}

/** Replaces the common tag list (deduplicated, stored order); keeps the state when the list is unchanged. */
function withCommonTags(data: EditorData, tags: readonly string[]): EditorData {
  const next = commonTagsDocument.canonicalize([...new Set(tags)]);
  const same = next.length === data.commonTags.length && next.every((t, i) => t === data.commonTags[i]);
  return same ? data : { ...data, commonTags: next };
}

function checkAliases(aliases: Aliases): Aliases {
  const parsed = aliasesSchema.safeParse(aliases);
  if (!parsed.success) throw new EditError("invalid-aliases", parsed.error.message);
  return parsed.data;
}

// ---- Tags on selected photos -------------------------------------------------------------

export const addTags =
  (ids: readonly string[], tags: readonly string[]): Edit =>
  (data) => {
    const add = resolveInputTags(tags, data.aliases);
    return updatePhotos(data, ids, (p) => withTags(p, [...p.tags, ...add], data.aliases));
  };

export const removeTags =
  (ids: readonly string[], tags: readonly string[]): Edit =>
  (data) => {
    const drop = new Set(resolveInputTags(tags, data.aliases));
    return updatePhotos(data, ids, (p) => withTags(p, p.tags.filter((t) => !drop.has(t)), data.aliases));
  };

/** Replaces the whole tag list of every selected photo. An empty list clears the tags. */
export const replaceTags =
  (ids: readonly string[], tags: readonly string[]): Edit =>
  (data) => {
    const next = resolveInputTags(tags, data.aliases);
    return updatePhotos(data, ids, (p) => withTags(p, next, data.aliases));
  };

export interface TagCount {
  tag: string;
  /** Selected photos that carry the tag. */
  count: number;
  /** Number of selected photos, for display as count/total (for example 12/30). */
  total: number;
}

/** Every tag in the selection with its count; most used first, then by name. */
export function batchTagCounts(data: EditorData, ids: readonly string[]): TagCount[] {
  const unique = [...new Set(ids)];
  const counts = new Map<string, number>();
  for (const id of unique) {
    for (const t of data.photos[id]?.tags ?? []) counts.set(t, (counts.get(t) ?? 0) + 1);
  }
  return [...counts]
    .map(([tag, count]) => ({ tag, count, total: unique.length }))
    .sort((a, b) => b.count - a.count || (a.tag < b.tag ? -1 : a.tag > b.tag ? 1 : 0));
}

/** Batch panel click: removes the tag from the whole selection when every photo has it, otherwise adds it to all. */
export const toggleBatchTag =
  (ids: readonly string[], tag: string): Edit =>
  (data) => {
    const [resolved] = resolveInputTags([tag], data.aliases);
    const all = ids.length > 0 && ids.every((id) => data.photos[id]?.tags.includes(resolved as string));
    return all ? removeTags(ids, [tag])(data) : addTags(ids, [tag])(data);
  };

// ---- Other fields ----------------------------------------------------------------------

export const setTitle =
  (ids: readonly string[], title: string): Edit =>
  (data) =>
    updatePhotos(data, ids, (p) => ({ ...p, title }));

export const setDescription =
  (ids: readonly string[], description: string): Edit =>
  (data) =>
    updatePhotos(data, ids, (p) => ({ ...p, description }));

export const setHidden =
  (ids: readonly string[], hidden: boolean): Edit =>
  (data) =>
    updatePhotos(data, ids, (p) => ({ ...p, hidden }));

/** Original download switch. Use `countWithGps` first to warn about public GPS data (FR-8.2). */
export const setDownloadable =
  (ids: readonly string[], downloadable: boolean): Edit =>
  (data) =>
    updatePhotos(data, ids, (p) => ({ ...p, downloadable }));

export const setLicense =
  (ids: readonly string[], license: License): Edit =>
  (data) => {
    if (!(LICENSES as readonly string[]).includes(license)) throw new EditError("invalid-license", `unknown license ${license}`);
    return updatePhotos(data, ids, (p) => ({ ...p, license }));
  };

/**
 * Manual date taken: the source becomes `manual` and the year follows the new local date, which
 * moves the photo to that year's file on save (an undated photo leaves photos-unknown.json).
 */
export const setTakenAt =
  (ids: readonly string[], takenAt: string): Edit =>
  (data) => {
    if (!isTakenAt(takenAt)) throw new EditError("invalid-taken-at", `invalid takenAt ${takenAt}`);
    return updatePhotos(data, ids, (p) => withDerivedYear({ ...p, takenAt, dateSource: "manual" }));
  };

/**
 * Batch date taken (AC-7.30): `date` is YYYY-MM-DD, `time` HH:MM:SS or empty. Without a time a dated
 * photo keeps its own and an undated one gets midnight. Every photo keeps its UTC offset.
 */
export const setDateTaken =
  (ids: readonly string[], date: string, time = ""): Edit =>
  (data) =>
    updatePhotos(data, ids, (p) => {
      const undated = p.dateSource === "file";
      const offset = /(?:Z|[+-]\d{2}:\d{2})$/.exec(p.takenAt.slice(DATE_LENGTH))?.[0] ?? "";
      const rest = time === "" && !undated ? p.takenAt.slice(DATE_LENGTH) : `T${time === "" ? "00:00:00" : time}${offset}`;
      const takenAt = `${date}${rest}`;
      if (!isTakenAt(takenAt)) throw new EditError("invalid-taken-at", `invalid takenAt ${takenAt}`);
      if (!undated && takenAt === p.takenAt) return p;
      return withDerivedYear({ ...p, takenAt, dateSource: "manual" });
    });

/**
 * Clears the date taken (AC-7.23): the photo becomes undated again (`dateSource` "file", no
 * `year`), which moves it to photos-unknown.json on save. `takenAt` goes back to the file time
 * in `fileTimes` (the time it had before a manual date, when still known, for example from the
 * data as loaded), otherwise it is kept as stored. An undated photo is left unchanged.
 */
export const clearTakenAt =
  (ids: readonly string[], fileTimes: Readonly<Record<string, string>> = {}): Edit =>
  (data) =>
    updatePhotos(data, ids, (p) => {
      if (p.dateSource === "file") return p;
      const fileTime = fileTimes[p.id];
      const takenAt = fileTime !== undefined && isTakenAt(fileTime) ? fileTime : p.takenAt;
      return withDerivedYear({ ...p, takenAt, dateSource: "file" });
    });

const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** Place correction written to geoOverride (rounded to 3 decimals); `null` removes the correction. EXIF geo is never touched. */
export const setGeoOverride =
  (ids: readonly string[], geo: LatLng | null): Edit =>
  (data) => {
    if (geo === null) {
      return updatePhotos(data, ids, (p) => {
        const rest = { ...p };
        delete rest.geoOverride;
        return rest;
      });
    }
    const lat = round3(geo.lat);
    const lng = round3(geo.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      throw new EditError("invalid-geo", "coordinates out of range");
    }
    return updatePhotos(data, ids, (p) => ({ ...p, geoOverride: { lat, lng } }));
  };

/** Removes the photos from the gallery. On save their ledger status becomes `ignored`; S3 is never touched here. */
export const deletePhotos =
  (ids: readonly string[]): Edit =>
  (data) => {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return data;
    for (const id of unique) {
      if (!data.photos[id]) throw new EditError("unknown-photo", `unknown photo ${id}`);
    }
    const removed = new Set(unique);
    const photos = Object.fromEntries(Object.entries(data.photos).filter(([id]) => !removed.has(id)));
    const deleted = [...new Set([...data.deleted, ...unique])].sort();
    return { ...data, photos, deleted };
  };

/** How many of the photos have GPS (EXIF geo or a corrected place); the UI asks for confirmation before making them downloadable. */
export function countWithGps(data: EditorData, ids: readonly string[]): number {
  let n = 0;
  for (const id of new Set(ids)) {
    const p = data.photos[id];
    if (p && (p.geo !== undefined || p.geoOverride !== undefined)) n++;
  }
  return n;
}

// ---- Tag management ----------------------------------------------------------------------

/** Every tag in use with its number of photos (hidden included); most used first, then by name. */
export function allTagCounts(data: EditorData): { tag: string; count: number }[] {
  return batchTagCounts(data, Object.keys(data.photos)).map(({ tag, count }) => ({ tag, count }));
}

/** How many most-used tags the single and batch edit panels offer as chips. */
export const TOP_TAG_LIMIT = 10;

/**
 * Global rename. When the new name already exists this is a merge. The old tag's aliases move to the new name,
 * so afterwards no photo and no alias key carries the old tag.
 */
export const renameTag =
  (from: string, to: string): Edit =>
  (data) =>
    mergeTags([from], to)(data);

/** Merges every source tag into the target tag across all photos and the alias table. */
export const mergeTags =
  (sources: readonly string[], target: string): Edit =>
  (data) => {
    const [to] = resolveInputTags([target], data.aliases) as [string];
    const from = new Set(sources.map((s) => {
      const n = normalizeTag(s);
      if (n === "") throw new EditError("empty-tag", "tag is blank");
      return n;
    }));
    from.delete(to);
    if (from.size === 0) return data;

    const aliases: Record<string, string[]> = {};
    const moved: string[] = [];
    for (const [key, list] of Object.entries(data.aliases)) {
      if (from.has(key)) moved.push(...list);
      else aliases[key] = [...list];
    }
    if (moved.length > 0) aliases[to] = [...new Set([...(aliases[to] ?? []), ...moved])].sort();
    const nextAliases = checkAliases(aliases);

    const next = updateAllPhotos(data, (p) =>
      p.tags.some((t) => from.has(t)) ? withTags(p, p.tags.map((t) => (from.has(t) ? to : t)), nextAliases) : p,
    );
    const withAliases = moved.length > 0 ? { ...next, aliases: nextAliases } : next;
    return withCommonTags(withAliases, withAliases.commonTags.map((t) => (from.has(t) ? to : t)));
  };

/** Removes the tag from every photo and from the common tags, and drops its alias entry. */
export const deleteTag =
  (tag: string): Edit =>
  (data) => {
    const t = normalizeTag(tag);
    if (t === "") throw new EditError("empty-tag", "tag is blank");
    const next = withCommonTags(
      updateAllPhotos(data, (p) => (p.tags.includes(t) ? { ...p, tags: p.tags.filter((x) => x !== t) } : p)),
      data.commonTags.filter((x) => x !== t),
    );
    if (!(t in data.aliases)) return next;
    return { ...next, aliases: withoutKey(data.aliases, t) };
  };

/**
 * Sets the alias list of a canonical tag (an empty list removes the entry). Photos that carry one of the
 * aliases as a tag get the canonical tag instead, the same mapping that upload and save apply.
 */
export const setAliases =
  (canonical: string, aliasList: readonly string[]): Edit =>
  (data) => {
    const key = normalizeTag(canonical);
    if (key === "") throw new EditError("empty-tag", "tag is blank");
    const list = [...new Set(aliasList.map(normalizeTag).filter((a) => a !== ""))].sort();
    const rest = withoutKey(data.aliases, key);
    const nextAliases = checkAliases(list.length > 0 ? { ...rest, [key]: list } : rest);
    const next = updateAllPhotos(data, (p) => withTags(p, p.tags, nextAliases));
    // A common tag that is now an alias becomes its canonical tag.
    return withCommonTags({ ...next, aliases: nextAliases }, next.commonTags.map((t) => resolveTag(t, nextAliases)));
  };

/** Adds one alias to a canonical tag. */
export const addAlias =
  (alias: string, canonical: string): Edit =>
  (data) =>
    setAliases(canonical, [...(data.aliases[normalizeTag(canonical)] ?? []), alias])(data);

/** Removes one alias wherever it is listed. Photo tags are not changed. */
export const removeAlias =
  (alias: string): Edit =>
  (data) => {
    const a = normalizeTag(alias);
    let changed = false;
    const aliases: Record<string, string[]> = {};
    for (const [key, list] of Object.entries(data.aliases)) {
      const kept = list.filter((x) => x !== a);
      if (kept.length !== list.length) changed = true;
      if (kept.length > 0) aliases[key] = kept;
    }
    return changed ? { ...data, aliases } : data;
  };

// ---- Common tags (data/common-tags.json) -------------------------------------------------

/**
 * Adds a tag to the common tags: normalized, an alias becomes its canonical tag, and a tag no
 * photo uses yet is allowed. Adding a tag that is already listed changes nothing.
 */
export const addCommonTag =
  (tag: string): Edit =>
  (data) => {
    const [resolved] = resolveInputTags([tag], data.aliases) as [string];
    return withCommonTags(data, [...data.commonTags, resolved]);
  };

/** Removes a tag from the common tags; photos keep it. */
export const removeCommonTag =
  (tag: string): Edit =>
  (data) => {
    const t = normalizeTag(tag);
    return withCommonTags(data, data.commonTags.filter((x) => x !== t));
  };

/**
 * Every common tag with its number of photos (hidden included, like the tag bar): most photos
 * first, ties by name, so tags no photo uses come last.
 */
export function commonTagCounts(data: EditorData): { tag: string; count: number }[] {
  const counts = new Map(allTagCounts(data).map((x) => [x.tag, x.count]));
  return data.commonTags
    .map((tag) => ({ tag, count: counts.get(tag) ?? 0 }))
    .sort((a, b) => b.count - a.count || (a.tag < b.tag ? -1 : a.tag > b.tag ? 1 : 0));
}

/** How many of the photos carry the tag, for the common tag chips of the edit panels. */
export function countWithTag(data: EditorData, ids: readonly string[], tag: string): number {
  let n = 0;
  for (const id of new Set(ids)) if (data.photos[id]?.tags.includes(tag)) n++;
  return n;
}
