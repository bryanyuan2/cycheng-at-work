// data/index.json computation, shared by cli upload, admin save and the site build.

import type { Config, ConfigInput, GalleryIndex, NameCount, Photo } from "./schemas.ts";
import { configSchema } from "./schemas.ts";
import { compareStrings } from "./tags.ts";
import { parseWith } from "./validate.ts";

function toCounts(counts: Map<string, number>): NameCount[] {
  return [...counts]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || compareStrings(a.name, b.name));
}

function bump(map: Map<string, number>, key: string | undefined): void {
  if (key) map.set(key, (map.get(key) ?? 0) + 1);
}

/**
 * Builds index.json from all photo records. Hidden photos are excluded from photoYears and
 * every count. undatedYears counts public photos whose dateSource is "file", per year.
 * Order is canonical: years and undatedYears descending; tags, cameras and lenses by count
 * descending then name; featuredTags/featuredLimit copied from config as-is.
 * Throws SchemaValidationError for an invalid config, and Error when two records share an id.
 */
export function buildIndex(photos: readonly Photo[], config: Config | ConfigInput = {}): GalleryIndex {
  const cfg = parseWith(configSchema, config, "config");
  const seen = new Set<string>();
  const years = new Map<number, number>();
  const undated = new Map<number, number>();
  const photoYears: Record<string, number> = {};
  const tags = new Map<string, number>();
  const cameras = new Map<string, number>();
  const lenses = new Map<string, number>();

  for (const p of photos) {
    if (seen.has(p.id)) throw new Error(`Duplicate photo id ${p.id}`);
    seen.add(p.id);
    if (p.hidden) continue;
    years.set(p.year, (years.get(p.year) ?? 0) + 1);
    if (p.dateSource === "file") undated.set(p.year, (undated.get(p.year) ?? 0) + 1);
    photoYears[p.id] = p.year;
    for (const t of new Set(p.tags)) bump(tags, t);
    bump(cameras, p.exif.camera);
    bump(lenses, p.exif.lens);
  }

  const sortedPhotoYears: Record<string, number> = {};
  for (const id of Object.keys(photoYears).sort(compareStrings)) sortedPhotoYears[id] = photoYears[id] as number;

  return {
    years: [...years].sort(([a], [b]) => b - a).map(([year, count]) => ({ year, count })),
    photoYears: sortedPhotoYears,
    undatedYears: [...undated].sort(([a], [b]) => b - a).map(([year, count]) => ({ year, count })),
    tags: toCounts(tags),
    cameras: toCounts(cameras),
    lenses: toCounts(lenses),
    featuredTags: [...cfg.featuredTags],
    featuredLimit: cfg.featuredLimit,
  };
}

/**
 * Tags to show in the tag bar: config.featuredTags in their order when set, otherwise the
 * most used tags; at most featuredLimit either way. Tags with no visible photo are skipped.
 */
export function effectiveFeaturedTags(index: Pick<GalleryIndex, "featuredTags" | "featuredLimit" | "tags">): string[] {
  const used = new Set(index.tags.filter((t) => t.count > 0).map((t) => t.name));
  const source = index.featuredTags.length > 0 ? index.featuredTags : index.tags.map((t) => t.name);
  return source.filter((t) => used.has(t)).slice(0, index.featuredLimit);
}
