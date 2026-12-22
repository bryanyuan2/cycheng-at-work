import type { GalleryIndex, NameCount } from "@gallery/shared";

/**
 * The "Filter" panel's common tags (AC-8.44): the owner's common tags that have at least one
 * public photo, with their index.json counts, most photos first, ties by name.
 */
export function commonTagEntries(commonTags: readonly string[], index: Pick<GalleryIndex, "tags">): NameCount[] {
  const counts = new Map(index.tags.map((t) => [t.name, t.count]));
  const out: NameCount[] = [];
  for (const name of new Set(commonTags)) {
    const count = counts.get(name) ?? 0;
    if (count > 0) out.push({ name, count });
  }
  return out.sort((a, b) => b.count - a.count || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}
