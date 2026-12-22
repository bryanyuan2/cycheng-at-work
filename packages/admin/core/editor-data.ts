// The in-memory editing state shared by the admin UI store and the save request.
// Browser-safe: no Node imports.

import { sortPhotos } from "@gallery/shared";
import type { Aliases, CommonTags, Photo } from "@gallery/shared";

/** Immutable editing state. Every edit returns a new object; unchanged photos keep their identity. */
export interface EditorData {
  /** Photo records still in the gallery, by id. */
  readonly photos: Readonly<Record<string, Photo>>;
  /** Ids deleted in this session (sorted). Saving removes them from the gallery JSON and marks them `ignored` in the ledger. */
  readonly deleted: readonly string[];
  /** Canonical tag -> aliases, as in data/aliases.json. */
  readonly aliases: Aliases;
  /** The owner's common tags (data/common-tags.json): canonical, normalized, sorted by name. */
  readonly commonTags: readonly string[];
}

/** Body of POST /api/preview and POST /api/save: the full desired state plus the revision it was based on. */
export interface SaveRequest {
  revision: string;
  photos: Photo[];
  deleted: string[];
  aliases: Aliases;
  commonTags: CommonTags;
}

export function editorDataFrom(photos: readonly Photo[], aliases: Aliases = {}, commonTags: readonly string[] = []): EditorData {
  const byId: Record<string, Photo> = {};
  for (const p of photos) byId[p.id] = p;
  return { photos: byId, deleted: [], aliases, commonTags: [...commonTags] };
}

/** Photos in canonical order (local takenAt, then id). */
export function photoList(data: EditorData): Photo[] {
  return sortPhotos(Object.values(data.photos));
}

export function toSaveRequest(data: EditorData, revision: string): SaveRequest {
  return {
    revision,
    photos: photoList(data),
    deleted: [...data.deleted],
    aliases: Object.fromEntries(Object.entries(data.aliases).map(([k, v]) => [k, [...v]])),
    commonTags: [...data.commonTags],
  };
}
