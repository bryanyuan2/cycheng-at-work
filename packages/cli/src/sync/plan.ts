import { DERIVATIVE_SIZES, derivativeKey, downloadKey } from "@gallery/shared";
import type { DerivativeSize, LedgerEntry, Photo, SyncPhotoState, SyncState } from "@gallery/shared";
import { latestByMd5 } from "@gallery/shared/node";
import type { CopySource } from "./store.ts";

/** sync handles everything; sync-downloads only adds and removes download copies (FR-15). */
export type SyncScope = "all" | "downloads";

/** One photo's state in the working tree, with what sync needs to act on it. */
export interface CurrentPhoto {
  id: string;
  state: SyncPhotoState;
  /** Authoritative original key: photo.original.key, or the ledger key of a deleted photo. */
  originalKey: string;
  /** The record, when the photo still has one (deleted photos usually do not). */
  photo?: Photo;
}

export type DeleteKind = "original" | DerivativeSize | "download";

export interface PlannedCopy extends CopySource {
  id: string;
}

export interface PlannedDelete {
  id: string;
  key: string;
  kind: DeleteKind;
}

/** S3 actions decided from the states alone, before checking what S3 already holds. */
export interface StatePlan {
  copies: PlannedCopy[];
  deletes: PlannedDelete[];
  /** Ids whose state differs from the snapshot. */
  changed: string[];
  /** Snapshot ids that are neither a photo record nor a deleted ledger entry any more. */
  unknown: string[];
  /** The snapshot to write after the whole sync succeeded. */
  next: SyncState;
}

/** State of a photo that has no snapshot entry: nothing has ever been synced for it. */
export const BASELINE: SyncPhotoState = { downloadable: false, hidden: false, ignored: false };

/** "A download copy should exist": downloadable, and not hidden or deleted (FR-15). */
export function wantsDownload(state: SyncPhotoState): boolean {
  return state.downloadable && !state.hidden && !state.ignored;
}

export function sameState(a: SyncPhotoState, b: SyncPhotoState): boolean {
  return a.downloadable === b.downloadable && a.hidden === b.hidden && a.ignored === b.ignored;
}

const ORIGINAL_KEY_ID = /\/([0-9a-f]{32})\.[a-z0-9]+$/;

/** Photo id of an original key (originals/YYYY/MM/<md5>.<ext>), if it has that shape. */
export function idFromOriginalKey(key: string): string | undefined {
  return ORIGINAL_KEY_ID.exec(key)?.[1];
}

/**
 * Current state of every photo, compared by id (never by file text): each photo record, plus
 * each ledger entry whose latest status is ignored (a photo deleted in the admin tool).
 */
export function currentPhotos(photos: ReadonlyMap<string, Photo>, ledger: readonly LedgerEntry[]): Map<string, CurrentPhoto> {
  const latest = latestByMd5(ledger);
  const out = new Map<string, CurrentPhoto>();
  for (const photo of photos.values()) {
    out.set(photo.id, {
      id: photo.id,
      state: { downloadable: photo.downloadable, hidden: photo.hidden, ignored: latest.get(photo.id)?.status === "ignored" },
      originalKey: photo.original.key,
      photo,
    });
  }
  for (const entry of latest.values()) {
    if (entry.status !== "ignored") continue;
    const id = idFromOriginalKey(entry.key) ?? entry.md5;
    // A companion file deleted on its own never takes the main photo's objects with it.
    if (out.has(id)) continue;
    out.set(id, { id, state: { downloadable: false, hidden: false, ignored: true }, originalKey: entry.key });
  }
  return new Map([...out].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

export function copyOf(current: CurrentPhoto): PlannedCopy | undefined {
  const { photo } = current;
  if (!photo) return undefined;
  return {
    id: current.id,
    originalKey: photo.original.key,
    downloadKey: downloadKey(photo.original.key),
    name: photo.original.name,
    mime: photo.original.mime,
  };
}

/** Every S3 object of a deleted photo: original, resized images and download copy. */
export function objectsOf(current: CurrentPhoto): PlannedDelete[] {
  return [
    { id: current.id, key: current.originalKey, kind: "original" },
    ...DERIVATIVE_SIZES.map((size) => ({ id: current.id, key: derivativeKey(size, current.id), kind: size })),
    { id: current.id, key: downloadKey(current.originalKey), kind: "download" },
  ];
}

/**
 * Snapshot comparison (FR-15): only photos whose downloadable/hidden/ignored state differs from
 * the last successful sync produce actions. A photo missing from the snapshot counts as BASELINE.
 */
export function planFromSnapshot(current: ReadonlyMap<string, CurrentPhoto>, snapshot: SyncState, scope: SyncScope): StatePlan {
  const plan: StatePlan = { copies: [], deletes: [], changed: [], unknown: [], next: { v: snapshot.v, photos: {} } };
  for (const id of Object.keys(snapshot.photos).sort()) if (!current.has(id)) plan.unknown.push(id);
  for (const c of current.values()) {
    const recorded = snapshot.photos[c.id];
    const before = recorded ?? BASELINE;
    if (c.state.ignored && !before.ignored && scope === "downloads") {
      // Deleting the original and resized images is the full sync's job, but a public download
      // copy goes now. The snapshot keeps the photo as not ignored (and no longer downloadable)
      // so the next full sync still deletes its remaining objects.
      if (wantsDownload(before)) {
        plan.changed.push(c.id);
        plan.deletes.push({ id: c.id, key: downloadKey(c.originalKey), kind: "download" });
      }
      if (recorded) plan.next.photos[c.id] = { ...recorded, downloadable: false };
      continue;
    }
    plan.next.photos[c.id] = c.state;
    if (sameState(c.state, before)) continue;
    plan.changed.push(c.id);
    if (c.state.ignored) {
      if (!before.ignored) plan.deletes.push(...objectsOf(c));
      continue;
    }
    const want = wantsDownload(c.state);
    const had = wantsDownload(before);
    if (want && !had) {
      const copy = copyOf(c);
      if (copy) plan.copies.push(copy);
    } else if (!want && had) {
      plan.deletes.push({ id: c.id, key: downloadKey(c.originalKey), kind: "download" });
    }
  }
  return plan;
}

/** The snapshot written after a full comparison: the current state of every photo. */
export function snapshotOf(current: ReadonlyMap<string, CurrentPhoto>, version: SyncState["v"], scope: SyncScope): SyncState {
  const photos: SyncState["photos"] = {};
  for (const c of current.values()) {
    // sync-downloads leaves deleted photos for the full sync: no entry means "not yet deleted".
    if (scope === "downloads" && c.state.ignored) continue;
    photos[c.id] = c.state;
  }
  return { v: version, photos };
}
