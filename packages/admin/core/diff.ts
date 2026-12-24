// Field-level diffs for the preview before saving. Browser-safe.

import { stableStringify } from "@gallery/shared";
import type { LedgerEntry, YearKey } from "@gallery/shared";

export interface FieldChange {
  /** Top-level field name, for example `tags` or `geoOverride`. */
  field: string;
  /** Value before; absent when the field was added. */
  before?: unknown;
  /** Value after; absent when the field was removed. */
  after?: unknown;
}

export interface PhotoChange {
  id: string;
  kind: "modified" | "deleted";
  /** Year file the record was in before the save ("unknown" for photos-unknown.json). */
  fromYear: YearKey;
  /** Year file the record is in after the save; absent for deleted photos. */
  toYear?: YearKey;
  /** Changed fields; empty for deleted photos. */
  fields: FieldChange[];
}

export interface FileChange {
  /** Path relative to the data directory, POSIX separators, for example `photos-2024.json`. */
  file: string;
  action: "create" | "update" | "delete" | "append";
}

export interface AliasChange {
  tag: string;
  before?: string[];
  after?: string[];
}

export interface CommonTagChange {
  tag: string;
  action: "add" | "remove";
}

/** Everything a save would change; the preview shows this and the save writes exactly this. */
export interface SavePreview {
  files: FileChange[];
  photos: PhotoChange[];
  aliases: AliasChange[];
  /** Common tags added to or removed from data/common-tags.json, by tag name. */
  commonTags: CommonTagChange[];
  /** Changed top-level fields of index.json (derived counts). */
  index: FieldChange[];
  /** Ledger lines that will be appended (deleted photos become `ignored`). */
  ledger: LedgerEntry[];
}

const keyOrder = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Top-level fields whose canonical JSON differs, in field name order. */
export function diffFields(before: object, after: object): FieldChange[] {
  const b = before as Record<string, unknown>;
  const a = after as Record<string, unknown>;
  const keys = [...new Set([...Object.keys(b), ...Object.keys(a)])].sort(keyOrder);
  const out: FieldChange[] = [];
  for (const field of keys) {
    const bv = b[field];
    const av = a[field];
    const bs = bv === undefined ? undefined : stableStringify(bv);
    const as = av === undefined ? undefined : stableStringify(av);
    if (bs === as) continue;
    const change: FieldChange = { field };
    if (bv !== undefined) change.before = bv;
    if (av !== undefined) change.after = av;
    out.push(change);
  }
  return out;
}

export function isEmptyPreview(p: SavePreview): boolean {
  return p.files.length === 0;
}
