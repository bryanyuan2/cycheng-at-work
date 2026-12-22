import { existsSync } from "node:fs";
import { join } from "node:path";
import type { S3Client } from "@aws-sdk/client-s3";
import { downloadKey, SYNC_STATE_VERSION, syncStateDocument } from "@gallery/shared";
import type { SyncState } from "@gallery/shared";
import { readJsonFile, writeJsonFile } from "@gallery/shared/node";
import { loadData } from "../upload/data.ts";
import { UsageError } from "../upload/upload.ts";
import { copyOf, currentPhotos, idFromOriginalKey, objectsOf, planFromSnapshot, snapshotOf, wantsDownload } from "./plan.ts";
import type { CurrentPhoto, PlannedCopy, PlannedDelete, SyncScope } from "./plan.ts";
import { DOWNLOADS_PREFIX, SyncStore } from "./store.ts";

export { UsageError };

/** data/.sync-state.json: the state after the last successful sync (committed to git). */
export const SYNC_STATE_FILE = ".sync-state.json";
/** Deletes are confirmed in batches of at most this many keys (FR-15). */
export const DELETE_BATCH = 100;

export interface SyncOptions {
  /** The gallery's data/ directory. */
  dataDir: string;
  bucket?: string;
  /** "downloads" for `sync-downloads`: only download copies are added and removed. */
  scope?: SyncScope;
  /** Only list what would be added and removed; change nothing in S3 or locally. */
  dryRun?: boolean;
  /** Delete without asking. */
  yes?: boolean;
}

export interface SyncDeps {
  /** S3 client, always supplied by the caller (never created here). */
  s3?: S3Client;
  log?: (line: string) => void;
  /**
   * Asks the owner a y/N question; resolves true only for yes. Leave it out when there is no
   * TTY: deletes then need `--yes`, otherwise nothing is deleted and the run fails.
   */
  confirm?: (question: string) => Promise<boolean>;
}

export interface SyncResult {
  dryRun: boolean;
  scope: SyncScope;
  /** True when there was no snapshot and S3 was compared in full. */
  fullComparison: boolean;
  /** Ids whose state differs from the snapshot (or, without one, that needed an S3 action). */
  processed: string[];
  /** Download keys copied (dry run: that would be copied). */
  added: string[];
  /** Keys deleted (dry run: that would be deleted). */
  removed: string[];
  /** Keys already in the wanted state in S3 (copy present, or object already gone). */
  skipped: string[];
  /** Keys left in place because the delete was not confirmed. */
  unconfirmed: string[];
  /** Snapshot ids that no longer match any photo or deleted ledger entry; dropped. */
  unknown: string[];
  /** No photo state changed, so nothing in S3 was touched. */
  nothingToSync: boolean;
  /** data/.sync-state.json was (re)written. */
  snapshotWritten: boolean;
}

interface Resolved {
  copies: PlannedCopy[];
  deletes: PlannedDelete[];
  skipped: string[];
  processed: Set<string>;
  next: SyncState;
  unknown: string[];
  changed: number;
}

async function readSnapshot(path: string): Promise<SyncState | undefined> {
  return existsSync(path) ? readJsonFile(path, syncStateDocument) : undefined;
}

/** Snapshot mode: decide by state, then check S3 only for those keys (a rerun skips what is done). */
async function resolveFromSnapshot(
  store: SyncStore,
  current: ReadonlyMap<string, CurrentPhoto>,
  snapshot: SyncState,
  scope: SyncScope,
): Promise<Resolved> {
  const plan = planFromSnapshot(current, snapshot, scope);
  const out: Resolved = { copies: [], deletes: [], skipped: [], processed: new Set(plan.changed), next: plan.next, unknown: plan.unknown, changed: plan.changed.length };
  for (const copy of plan.copies) {
    if (await store.exists(copy.downloadKey)) out.skipped.push(copy.downloadKey);
    else out.copies.push(copy);
  }
  for (const del of plan.deletes) {
    if (await store.exists(del.key)) out.deletes.push(del);
    else out.skipped.push(del.key);
  }
  return out;
}

/**
 * No snapshot: compare the real contents of downloads/ with the desired set, and check every
 * remaining object of each deleted photo. Existing copies are never copied again.
 */
async function resolveFull(store: SyncStore, current: ReadonlyMap<string, CurrentPhoto>, scope: SyncScope): Promise<Resolved> {
  const listed = new Set(await store.list(DOWNLOADS_PREFIX));
  const out: Resolved = {
    copies: [],
    deletes: [],
    skipped: [],
    processed: new Set(),
    next: snapshotOf(current, SYNC_STATE_VERSION, scope),
    unknown: [],
    changed: 0,
  };
  const wanted = new Set<string>();
  const owners = new Map<string, string>();
  for (const c of current.values()) {
    owners.set(downloadKey(c.originalKey), c.id);
    if (!wantsDownload(c.state)) continue;
    const copy = copyOf(c);
    if (!copy) continue;
    wanted.add(copy.downloadKey);
    if (listed.has(copy.downloadKey)) continue;
    out.copies.push(copy);
    out.processed.add(c.id);
  }
  for (const key of [...listed].sort()) {
    if (wanted.has(key)) continue;
    const id = owners.get(key) ?? idFromOriginalKey(key) ?? "";
    out.deletes.push({ id, key, kind: "download" });
    if (id) out.processed.add(id);
  }
  if (scope === "all") {
    for (const c of current.values()) {
      if (!c.state.ignored) continue;
      for (const del of objectsOf(c)) {
        if (del.kind === "download") continue; // covered by the listing above
        if (await store.exists(del.key)) {
          out.deletes.push(del);
          out.processed.add(c.id);
        }
      }
    }
  }
  out.changed = out.processed.size;
  return out;
}

function chunks<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/**
 * `npm run sync` / `npm run sync-downloads` (FR-15, FR-8.2): applies the photo states that
 * affect S3. The snapshot is written only after everything succeeded, so a rerun is safe.
 */
export async function runSync(options: SyncOptions, deps: SyncDeps = {}): Promise<SyncResult> {
  const log = deps.log ?? (() => undefined);
  const scope = options.scope ?? "all";
  const dryRun = options.dryRun ?? false;
  if (!deps.s3 || !options.bucket) throw new UsageError("an S3 client and bucket are required");
  const store = new SyncStore(deps.s3, options.bucket);

  const data = await loadData(options.dataDir);
  const current = currentPhotos(data.photos, data.ledger);
  const snapshotPath = join(options.dataDir, SYNC_STATE_FILE);
  const snapshot = await readSnapshot(snapshotPath);
  if (!snapshot) log("no sync snapshot: comparing S3 in full");

  const resolved = snapshot ? await resolveFromSnapshot(store, current, snapshot, scope) : await resolveFull(store, current, scope);
  for (const id of resolved.unknown) log(`dropped from the snapshot (no photo or ledger entry): ${id}`);

  const result: SyncResult = {
    dryRun,
    scope,
    fullComparison: !snapshot,
    processed: [...resolved.processed].sort(),
    added: [],
    removed: [],
    skipped: resolved.skipped,
    unconfirmed: [],
    unknown: resolved.unknown,
    nothingToSync: resolved.changed === 0 && resolved.copies.length === 0 && resolved.deletes.length === 0,
    snapshotWritten: false,
  };

  if (dryRun) {
    result.added = resolved.copies.map((c) => c.downloadKey);
    result.removed = resolved.deletes.map((d) => d.key);
    return result;
  }

  log(`processed: ${result.processed.length} photos`);
  for (const copy of resolved.copies) {
    await store.copyDownload(copy);
    result.added.push(copy.downloadKey);
    log(`copied ${copy.originalKey} -> ${copy.downloadKey}`);
  }

  const batches = chunks(resolved.deletes, DELETE_BATCH);
  for (const [index, batch] of batches.entries()) {
    log(`to delete (batch ${index + 1}/${batches.length}, ${batch.length} objects):`);
    for (const del of batch) log(`  ${del.key}`);
    let approved = options.yes === true;
    if (!approved) {
      if (deps.confirm) approved = await deps.confirm(`Delete these ${batch.length} objects? [y/N] `);
      else log("cannot ask for confirmation without a terminal; rerun with --yes to delete");
    }
    if (!approved) {
      result.unconfirmed = batches.slice(index).flatMap((b) => b.map((d) => d.key));
      log("not deleted; the snapshot is unchanged");
      return result;
    }
    for (const del of batch) {
      await store.delete(del.key);
      result.removed.push(del.key);
      log(`deleted ${del.key}`);
    }
  }

  const written = await writeJsonFile(snapshotPath, resolved.next, syncStateDocument);
  result.snapshotWritten = written.written;
  return result;
}

/** Process exit code of a finished run: non-zero when deletes were left unconfirmed (FR-15). */
export function syncExitCode(result: SyncResult): number {
  return result.unconfirmed.length > 0 ? 1 : 0;
}
