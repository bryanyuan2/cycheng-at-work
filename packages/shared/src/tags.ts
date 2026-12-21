// Tag normalization and alias resolution.

/** Map of canonical tag -> alias list, as stored in data/aliases.json. */
export type AliasMap = Readonly<Record<string, readonly string[]>>;

/**
 * Normalizes one tag: Unicode NFKC (folds full-width forms), trims, collapses
 * whitespace runs to a single space, and lower-cases. May return "" for blank input.
 */
export function normalizeTag(tag: string): string {
  return tag.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase();
}

/** True when the tag is non-empty and already normalized. */
export function isNormalizedTag(tag: string): boolean {
  return tag !== "" && normalizeTag(tag) === tag;
}

/** Builds a lookup from normalized alias -> canonical tag. */
export function buildAliasLookup(aliases: AliasMap): Map<string, string> {
  const lookup = new Map<string, string>();
  for (const [canonical, list] of Object.entries(aliases)) {
    for (const alias of list) lookup.set(normalizeTag(alias), normalizeTag(canonical));
  }
  return lookup;
}

/** Normalizes a tag and converts it to its canonical tag when it is a known alias. */
export function resolveTag(tag: string, aliases: AliasMap | Map<string, string>): string {
  const lookup = aliases instanceof Map ? aliases : buildAliasLookup(aliases);
  const n = normalizeTag(tag);
  return lookup.get(n) ?? n;
}

/** Code-unit string comparison; locale-independent so output is identical on every machine. */
export function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Normalizes and alias-resolves a tag list, drops blanks and duplicates, and sorts it.
 * This is the form stored in photo records.
 */
export function normalizeTags(tags: readonly string[], aliases: AliasMap = {}): string[] {
  const lookup = buildAliasLookup(aliases);
  const out = new Set<string>();
  for (const t of tags) {
    const r = resolveTag(t, lookup);
    if (r) out.add(r);
  }
  return [...out].sort(compareStrings);
}
