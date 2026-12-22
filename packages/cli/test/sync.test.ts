import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CopyObjectCommand, DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { mockClient } from "aws-sdk-client-mock";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DERIVATIVE_SIZES, derivativeKey, downloadKey, syncStateDocument } from "@gallery/shared";
import type { Photo, SyncState } from "@gallery/shared";
import { md5Bytes, readJsonFile } from "@gallery/shared/node";
import { runUpload } from "../src/upload/upload.ts";
import { NOTHING_TO_SYNC, formatSyncSummary } from "../src/sync/report.ts";
import { runSync, syncExitCode } from "../src/sync/sync.ts";
import type { SyncDeps, SyncOptions, SyncResult } from "../src/sync/sync.ts";
import { readLedger, snapshotDir } from "./helpers/data.ts";
import {
  appendLedger,
  installSyncBucket,
  ledgerEntry,
  makePhoto,
  newClient,
  seedUploaded,
  snapshotFor,
  writePhotoFiles,
  writeSnapshot,
} from "./helpers/sync-fixtures.ts";
import type { FakeBucket, FakeObject } from "./helpers/sync-fixtures.ts";

const s3 = mockClient(S3Client);

let root: string;
let dataDir: string;
let bucket: FakeBucket;
let logs: string[];

beforeEach(() => {
  s3.reset();
  root = mkdtempSync(join(tmpdir(), "cli-sync-"));
  dataDir = join(root, "data");
  bucket = installSyncBucket(s3);
  logs = [];
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

function photos(count: number, overrides: (n: number) => Partial<Photo> = () => ({})): Photo[] {
  return Array.from({ length: count }, (_, n) => makePhoto(n, overrides(n)));
}

/** A gallery that was uploaded and synced: records, ledger, S3 objects and a matching snapshot. */
async function syncedGallery(list: readonly Photo[]): Promise<void> {
  await writePhotoFiles(dataDir, list);
  await appendLedger(dataDir, list.map((p) => ledgerEntry(p)));
  seedUploaded(bucket.objects, list);
  for (const p of list) {
    if (p.downloadable && !p.hidden) bucket.objects.set(downloadKey(p.original.key), { body: `original-${p.id}` });
  }
  await writeSnapshot(dataDir, snapshotFor(list));
}

/** The admin tool saving edited records. */
async function save(list: readonly Photo[]): Promise<void> {
  await writePhotoFiles(dataDir, list);
}

/** The admin tool deleting photos: records removed, ledger marked ignored. */
async function deletePhotos(all: readonly Photo[], gone: readonly Photo[]): Promise<Photo[]> {
  const ids = new Set(gone.map((p) => p.id));
  const rest = all.filter((p) => !ids.has(p.id));
  for (const name of readdirSync(dataDir)) if (name.startsWith("photos-")) rmSync(join(dataDir, name));
  await writePhotoFiles(dataDir, rest);
  await appendLedger(dataDir, gone.map((p) => ledgerEntry(p, "ignored")));
  return rest;
}

function sync(options: Partial<SyncOptions> = {}, deps: Partial<SyncDeps> = {}): Promise<SyncResult> {
  return runSync({ dataDir, bucket: "test-bucket", ...options }, { s3: newClient(), log: (line) => logs.push(line), ...deps });
}

const yes = () => Promise.resolve(true);
const no = () => Promise.resolve(false);

function snapshotText(): string | undefined {
  const path = join(dataDir, ".sync-state.json");
  return existsSync(path) ? readFileSync(path, "utf8") : undefined;
}

async function readSnapshot(): Promise<SyncState> {
  return readJsonFile(join(dataDir, ".sync-state.json"), syncStateDocument);
}

function downloadKeys(): string[] {
  return [...bucket.objects.keys()].filter((k) => k.startsWith("downloads/")).sort();
}

function sorted(keys: readonly string[]): string[] {
  return [...keys].sort();
}

function allKeysOf(p: Photo): string[] {
  return [p.original.key, ...DERIVATIVE_SIZES.map((s) => derivativeKey(s, p.id)), downloadKey(p.original.key)];
}

describe("sync: state snapshot comparison", () => {
  it("AC-15.1: after batch-changing tags of 30 photos, sync prints nothing to sync and sends no S3 write or delete", async () => {
    const list = photos(40, (n) => ({ downloadable: n % 4 === 0 }));
    await syncedGallery(list);
    const before = snapshotText();
    await save(list.map((p, n) => (n < 30 ? { ...p, tags: ["cat", `tag-${n}`], title: `edited ${n}` } : p)));

    const result = await sync();

    expect(formatSyncSummary(result)).toBe(NOTHING_TO_SYNC);
    expect(bucket.commands()).toBe(0);
    expect(s3.commandCalls(CopyObjectCommand)).toHaveLength(0);
    expect(s3.commandCalls(DeleteObjectCommand)).toHaveLength(0);
    expect(s3.commandCalls(PutObjectCommand)).toHaveLength(0);
    expect(snapshotText()).toBe(before);
  });

  it("AC-15.8: reordered or reformatted JSON with the same content prints nothing to sync", async () => {
    const list = photos(12, (n) => ({ downloadable: n % 3 === 0, tags: ["b", "a"].slice(0, n % 3) }));
    await syncedGallery(list);
    // Same records: reversed array order, reversed key order, other indentation, no trailing newline.
    for (const name of readdirSync(dataDir).filter((f) => f.startsWith("photos-"))) {
      const records = JSON.parse(readFileSync(join(dataDir, name), "utf8")) as Record<string, unknown>[];
      const shuffled = records.reverse().map((r) => Object.fromEntries(Object.entries(r).reverse()));
      writeFileSync(join(dataDir, name), JSON.stringify(shuffled, null, 4));
    }

    const result = await sync();

    expect(formatSyncSummary(result)).toBe(NOTHING_TO_SYNC);
    expect(bucket.commands()).toBe(0);
  });

  it("AC-15.2: making 30 photos downloadable copies only those 30, logs 30 processed and calls S3 for no other photo", async () => {
    const list = photos(50);
    await syncedGallery(list);
    const chosen = new Set(list.slice(10, 40).map((p) => p.id));
    await save(list.map((p) => (chosen.has(p.id) ? { ...p, downloadable: true } : p)));

    const result = await sync();

    const expected = list.filter((p) => chosen.has(p.id)).map((p) => downloadKey(p.original.key));
    expect(sorted(result.added)).toEqual(sorted(expected));
    expect(sorted(bucket.copied)).toEqual(sorted(expected));
    expect(result.processed).toHaveLength(30);
    expect(logs).toContain("processed: 30 photos");
    expect(formatSyncSummary(result)).toContain("Processed photos: 30");
    const allowed = new Set(expected);
    expect(bucket.keysTouched.filter((k) => !allowed.has(k))).toEqual([]);
    expect(s3.commandCalls(DeleteObjectCommand)).toHaveLength(0);
  });

  it("AC-15.3: turning 5 back removes only those 5 copies, and only after yes (or --yes)", async () => {
    const list = photos(30, () => ({ downloadable: true }));
    await syncedGallery(list);
    const off = new Set(list.slice(0, 5).map((p) => p.id));
    const edited = list.map((p) => (off.has(p.id) ? { ...p, downloadable: false } : p));
    await save(edited);
    const expected = sorted(list.filter((p) => off.has(p.id)).map((p) => downloadKey(p.original.key)));

    const declined = await sync({}, { confirm: no });
    expect(s3.commandCalls(DeleteObjectCommand)).toHaveLength(0);
    expect(sorted(declined.unconfirmed)).toEqual(expected);
    expect(syncExitCode(declined)).not.toBe(0);
    expect(downloadKeys()).toHaveLength(30);

    const confirm = vi.fn(yes);
    const approved = await sync({}, { confirm });
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(sorted(approved.removed)).toEqual(expected);
    expect(sorted(bucket.deleted)).toEqual(expected);
    expect(downloadKeys()).toHaveLength(25);
    expect(syncExitCode(approved)).toBe(0);

    // --yes skips the prompt.
    const again = edited.map((p) => (p.id === list[5]?.id ? { ...p, downloadable: false } : p));
    await save(again);
    const ask = vi.fn(no);
    const withYes = await sync({ yes: true }, { confirm: ask });
    expect(ask).not.toHaveBeenCalled();
    expect(withYes.removed).toEqual([downloadKey(list[5]?.original.key ?? "")]);
  });

  it("AC-15.9: downloadable, sync, turned back, sync (no commit between): downloads/ keeps no copy", async () => {
    const list = photos(4);
    await syncedGallery(list);
    const target = list[2] as Photo;
    await save(list.map((p) => (p.id === target.id ? { ...p, downloadable: true } : p)));
    await sync();
    expect(downloadKeys()).toEqual([downloadKey(target.original.key)]);

    await save(list);
    await sync({ yes: true });
    expect(downloadKeys()).toEqual([]);
    expect((await readSnapshot()).photos[target.id]).toEqual({ downloadable: false, hidden: false, ignored: false });
  });

  it("AC-15.10: unhiding a hidden downloadable photo recreates its copy; hiding never deletes the original or resized images", async () => {
    const list = photos(3, (n) => ({ downloadable: true, hidden: n === 0 }));
    await syncedGallery(list);
    const hidden = list[0] as Photo;
    const shown = list[1] as Photo;
    expect(bucket.objects.has(downloadKey(hidden.original.key))).toBe(false);

    await save(list.map((p) => (p.id === hidden.id ? { ...p, hidden: false } : p)));
    const unhide = await sync();
    expect(unhide.added).toEqual([downloadKey(hidden.original.key)]);
    expect(bucket.objects.has(downloadKey(hidden.original.key))).toBe(true);

    await save(list.map((p) => (p.id === shown.id ? { ...p, hidden: true } : p.id === hidden.id ? { ...p, hidden: false } : p)));
    const hide = await sync({ yes: true });
    expect(hide.removed).toEqual([downloadKey(shown.original.key)]);
    for (const key of allKeysOf(shown).slice(0, 4)) expect(bucket.objects.has(key)).toBe(true);
    expect(bucket.deleted).toEqual([downloadKey(shown.original.key)]);
  });

  it("AC-15.7: after success the snapshot is the post-sync state; after a failure it keeps its old value", async () => {
    const list = photos(6);
    await syncedGallery(list);
    const before = snapshotText();
    const edited = list.map((p, n) => ({ ...p, downloadable: n < 3, hidden: n === 5 }));
    await save(edited);

    bucket.failAt(2);
    await expect(sync()).rejects.toThrow(/injected failure/);
    expect(snapshotText()).toBe(before);

    bucket.failAt(undefined);
    await sync();
    expect(await readSnapshot()).toEqual(snapshotFor(edited));
  });
});

describe("sync: deleted photos", () => {
  it("AC-15.11: lists originals, resized images and download copies of 3 deleted photos and deletes only after yes", async () => {
    const list = photos(8, (n) => ({ downloadable: n === 1 }));
    await syncedGallery(list);
    const gone = list.slice(0, 3);
    const rest = await deletePhotos(list, gone);
    const expected = sorted(gone.flatMap((p) => allKeysOf(p)).filter((k) => bucket.objects.has(k)));
    expect(expected).toHaveLength(3 * 4 + 1);

    const confirm = vi.fn(yes);
    const result = await sync({}, { confirm });

    expect(confirm).toHaveBeenCalledTimes(1);
    for (const key of expected) expect(logs).toContain(`  ${key}`);
    expect(sorted(result.removed)).toEqual(expected);
    expect(sorted(bucket.deleted)).toEqual(expected);
    for (const p of rest) for (const key of allKeysOf(p).slice(0, 4)) expect(bucket.objects.has(key)).toBe(true);
    expect(syncExitCode(result)).toBe(0);
    const after = await readSnapshot();
    for (const p of gone) expect(after.photos[p.id]).toEqual({ downloadable: false, hidden: false, ignored: true });

    // Already deleted: the next sync has nothing to do.
    s3.resetHistory();
    const next = await sync();
    expect(formatSyncSummary(next)).toBe(NOTHING_TO_SYNC);
  });

  it("AC-15.11: answering no, or no TTY without --yes, sends no delete and exits non-zero", async () => {
    const list = photos(5);
    await syncedGallery(list);
    await deletePhotos(list, list.slice(0, 3));
    const before = snapshotText();

    const declined = await sync({}, { confirm: no });
    expect(s3.commandCalls(DeleteObjectCommand)).toHaveLength(0);
    expect(syncExitCode(declined)).not.toBe(0);
    expect(declined.unconfirmed).toHaveLength(12);

    const noTty = await sync();
    expect(s3.commandCalls(DeleteObjectCommand)).toHaveLength(0);
    expect(syncExitCode(noTty)).not.toBe(0);
    expect(logs.some((l) => l.includes("--yes"))).toBe(true);
    expect(snapshotText()).toBe(before);

    const forced = await sync({ yes: true });
    expect(forced.removed).toHaveLength(12);
    expect(syncExitCode(forced)).toBe(0);
  });

  it("AC-15.11: deletes are confirmed in batches of at most 100 keys", async () => {
    const list = photos(25);
    await syncedGallery(list);
    await deletePhotos(list, list.slice(0, 21));
    const more = photos(30).slice(25);
    // Five more deleted photos that were uploaded but never synced (no snapshot entry).
    seedUploaded(bucket.objects, more);
    await appendLedger(dataDir, more.map((p) => ledgerEntry(p, "ignored")));

    const questions: string[] = [];
    const result = await sync({}, { confirm: (q) => (questions.push(q), Promise.resolve(true)) });

    expect(result.removed).toHaveLength(26 * 4);
    expect(questions).toEqual(["Delete these 100 objects? [y/N] ", "Delete these 4 objects? [y/N] "]);
  });

  it("AC-15.12: a rerun after a failed Nth delete finishes the rest without deleting twice; the ledger stays ignored and re-upload is skipped", async () => {
    const list = photos(6, (n) => ({ downloadable: n === 0 }));
    await syncedGallery(list);
    const gone = list.slice(0, 3);
    await deletePhotos(list, gone);
    const expected = sorted(gone.flatMap((p) => allKeysOf(p)).filter((k) => bucket.objects.has(k)));

    bucket.failDeleteAt(5);
    await expect(sync({ yes: true })).rejects.toThrow(/injected failure on delete/);
    expect(bucket.deleted).toHaveLength(4);
    bucket.failDeleteAt(undefined);
    await sync({ yes: true });

    expect(sorted(bucket.deleted)).toEqual(expected);
    expect(new Set(bucket.deleted).size).toBe(bucket.deleted.length);
    for (const key of expected) expect(bucket.objects.has(key)).toBe(false);
    const ledger = readLedger(dataDir);
    for (const p of gone) expect(ledger.filter((e) => e.md5 === p.id).at(-1)?.status).toBe("ignored");

    // Uploading the same file again is skipped (FR-3): the ledger still says ignored.
    const folder = join(root, "in");
    const bytes = Buffer.from("deleted photo bytes");
    const md5 = md5Bytes(bytes);
    const gonePhoto = makePhoto(99, { id: md5 });
    await appendLedger(dataDir, [ledgerEntry(gonePhoto, "ignored")]);
    await sync({ yes: true });
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, "again.jpg"), bytes);
    const upload = await runUpload({ folder, dataDir, cacheDir: join(root, ".cache"), dryRun: true });
    expect(upload.ignored.map((i) => i.id)).toEqual([md5]);
    expect(upload.added).toEqual([]);
  });
});

/** A gallery with several pending changes: copies, a hidden copy removal and a deleted photo. */
async function mixedChanges(): Promise<void> {
  const list = photos(8, (n) => ({ downloadable: n >= 6 }));
  await syncedGallery(list);
  const rest = await deletePhotos(list, [list[7] as Photo]);
  await save(rest.map((p, n) => (n < 3 ? { ...p, downloadable: true } : n === 6 ? { ...p, hidden: true } : p)));
}

describe("sync: interruptions and dry run", () => {
  it("AC-15.4: whichever S3 command fails, a rerun ends in the same S3 state and snapshot with nothing copied twice or missed", async () => {
    await mixedChanges();
    const start = snapshotDir(dataDir);
    const startObjects = new Map(bucket.objects);
    await sync({ yes: true });
    const total = bucket.commands();
    const referenceObjects = new Map(bucket.objects);
    const referenceSnapshot = snapshotText();
    const referenceCopies = sorted(bucket.copied);
    const referenceDeletes = sorted(bucket.deleted);
    expect(referenceCopies).toHaveLength(3);
    expect(referenceDeletes).toHaveLength(6);

    for (let n = 1; n <= total; n++) {
      rmSync(dataDir, { recursive: true, force: true });
      mkdirSync(dataDir, { recursive: true });
      for (const [rel, b64] of Object.entries(start)) writeFileSync(join(dataDir, rel), Buffer.from(b64, "base64"));
      s3.reset();
      bucket = installSyncBucket(s3, new Map<string, FakeObject>(startObjects));
      bucket.failAt(n);
      await expect(sync({ yes: true }), `failure on command ${n}`).rejects.toThrow(/injected failure/);
      bucket.failAt(undefined);
      await sync({ yes: true });
      expect(new Map(bucket.objects), `failure on command ${n}`).toEqual(referenceObjects);
      expect(snapshotText()).toBe(referenceSnapshot);
      expect(sorted(bucket.copied), `failure on command ${n}`).toEqual(referenceCopies);
      expect(sorted(bucket.deleted), `failure on command ${n}`).toEqual(referenceDeletes);
    }
  });

  it("AC-15.5: the --dry-run list matches the real run and changes no file", async () => {
    await mixedChanges();
    const before = snapshotDir(dataDir);

    const dry = await sync({ dryRun: true });
    expect(snapshotDir(dataDir)).toEqual(before);
    expect(s3.commandCalls(CopyObjectCommand)).toHaveLength(0);
    expect(s3.commandCalls(DeleteObjectCommand)).toHaveLength(0);
    const text = formatSyncSummary(dry);
    for (const key of [...dry.added, ...dry.removed]) expect(text).toContain(key);

    const real = await sync({ yes: true });
    expect(dry.added).toEqual(real.added);
    expect(dry.removed).toEqual(real.removed);
    expect(dry.added.length + dry.removed.length).toBeGreaterThan(0);
  });

  it("AC-15.5: --dry-run without a snapshot changes nothing either", async () => {
    await mixedChanges();
    rmSync(join(dataDir, ".sync-state.json"));
    const before = snapshotDir(dataDir);
    const dry = await sync({ dryRun: true });
    expect(snapshotDir(dataDir)).toEqual(before);
    const real = await sync({ yes: true });
    expect(dry.added).toEqual(real.added);
    expect(dry.removed).toEqual(real.removed);
  });
});

describe("sync: no snapshot (full comparison)", () => {
  it("AC-15.6: lists downloads/ and remaining objects of ignored entries, copies only missing copies and deletes only after confirmation", async () => {
    const list = photos(10, (n) => ({ downloadable: n < 5 }));
    await writePhotoFiles(dataDir, list);
    await appendLedger(dataDir, list.map((p) => ledgerEntry(p)));
    seedUploaded(bucket.objects, list);
    // Two copies already exist; one stray copy belongs to a photo that is no longer downloadable.
    for (const p of list.slice(0, 2)) bucket.objects.set(downloadKey(p.original.key), { body: `original-${p.id}` });
    const stray = list[7] as Photo;
    bucket.objects.set(downloadKey(stray.original.key), { body: "stale" });
    // Two deleted photos: one with every object left, one with only its thumb left.
    const goneA = makePhoto(20);
    const goneB = makePhoto(21);
    seedUploaded(bucket.objects, [goneA]);
    bucket.objects.set(derivativeKey("thumb", goneB.id), { body: "thumb" });
    await appendLedger(dataDir, [ledgerEntry(goneA, "ignored"), ledgerEntry(goneB, "ignored")]);
    expect(snapshotText()).toBeUndefined();

    const declined = await sync({}, { confirm: no });
    expect(declined.fullComparison).toBe(true);
    expect(s3.commandCalls(DeleteObjectCommand)).toHaveLength(0);
    expect(snapshotText()).toBeUndefined();
    expect(sorted(bucket.copied)).toEqual(sorted(list.slice(2, 5).map((p) => downloadKey(p.original.key))));

    s3.resetHistory();
    const confirm = vi.fn(yes);
    const result = await sync({}, { confirm });
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(result.added).toEqual([]); // nothing copied twice
    expect(sorted(result.removed)).toEqual(
      sorted([downloadKey(stray.original.key), goneA.original.key, ...DERIVATIVE_SIZES.map((s) => derivativeKey(s, goneA.id)), derivativeKey("thumb", goneB.id)]),
    );
    expect(sorted(bucket.copied)).toHaveLength(3);
    expect(downloadKeys()).toEqual(sorted(list.slice(0, 5).map((p) => downloadKey(p.original.key))));
    const snapshot = await readSnapshot();
    expect(snapshot.photos[goneA.id]).toEqual({ downloadable: false, hidden: false, ignored: true });
    expect(Object.keys(snapshot.photos)).toHaveLength(12);
  });
});

describe("sync-downloads", () => {
  it("AC-15.11: sync-downloads removes a newly deleted photo's download copy at once; the full sync deletes the rest", async () => {
    const list = photos(4, (n) => ({ downloadable: n < 2 }));
    await syncedGallery(list);
    const gone = list[0] as Photo;
    await deletePhotos(list, [gone]);

    const partial = await sync({ scope: "downloads", yes: true });
    expect(partial.removed).toEqual([downloadKey(gone.original.key)]);
    expect(bucket.objects.has(downloadKey(gone.original.key))).toBe(false);
    for (const key of allKeysOf(gone).slice(0, 4)) expect(bucket.objects.has(key)).toBe(true);
    expect((await readSnapshot()).photos[gone.id]).toEqual({ downloadable: false, hidden: false, ignored: false });

    // Same result as the no-snapshot path: the copy is gone there too.
    const again = await sync({ scope: "downloads", yes: true });
    expect(again.removed).toEqual([]);

    const full = await sync({ yes: true });
    expect(sorted(full.removed)).toEqual(sorted(allKeysOf(gone).slice(0, 4)));
    expect(full.skipped).toContain(downloadKey(gone.original.key));
    expect((await readSnapshot()).photos[gone.id]).toEqual({ downloadable: false, hidden: false, ignored: true });
    expect(new Set(bucket.deleted).size).toBe(bucket.deleted.length);
  });

  it("AC-8.27: setting 30 downloadable then off: downloads/ holds those 30, then none (5-minute cache)", async () => {
    const list = photos(35);
    await syncedGallery(list);
    await save(list.map((p, n) => (n < 30 ? { ...p, downloadable: true } : p)));
    await sync({ scope: "downloads" });
    expect(downloadKeys()).toEqual(sorted(list.slice(0, 30).map((p) => downloadKey(p.original.key))));
    for (const key of downloadKeys()) expect(bucket.objects.get(key)?.cacheControl).toBe("public, max-age=300");

    await save(list);
    await sync({ scope: "downloads", yes: true });
    expect(downloadKeys()).toEqual([]);
  });

  it("AC-6.5: downloads/ holds only photos whose downloadable is true and that are visible", async () => {
    const list = photos(12, (n) => ({ downloadable: n % 2 === 0, hidden: n % 3 === 0 }));
    await writePhotoFiles(dataDir, list);
    await appendLedger(dataDir, list.map((p) => ledgerEntry(p)));
    seedUploaded(bucket.objects, list);
    await sync({ scope: "downloads", yes: true });
    const expected = list.filter((p) => p.downloadable && !p.hidden).map((p) => downloadKey(p.original.key));
    expect(downloadKeys()).toEqual(sorted(expected));
  });

  it("AC-8.28: sync leaves downloads/ with no copy of a hidden photo", async () => {
    const list = photos(4, (n) => ({ downloadable: true, hidden: n === 1 }));
    await writePhotoFiles(dataDir, list);
    await appendLedger(dataDir, list.map((p) => ledgerEntry(p)));
    seedUploaded(bucket.objects, list);
    const hidden = list[1] as Photo;
    // A stale copy from before it was hidden is removed even without a snapshot.
    bucket.objects.set(downloadKey(hidden.original.key), { body: "stale" });
    await sync({ yes: true });
    expect(bucket.objects.has(downloadKey(hidden.original.key))).toBe(false);

    // With a snapshot: hiding a synced downloadable photo removes its copy.
    const shown = list[2] as Photo;
    await save(list.map((p) => (p.id === shown.id ? { ...p, hidden: true } : p)));
    await sync({ scope: "downloads", yes: true });
    expect(bucket.objects.has(downloadKey(shown.original.key))).toBe(false);
    expect(downloadKeys()).toHaveLength(2);
  });

  it("AC-15.11: sync-downloads leaves deleted photos' originals and resized images to the full sync", async () => {
    const list = photos(4);
    await syncedGallery(list);
    const gone = list[0] as Photo;
    await deletePhotos(list, [gone]);
    const result = await sync({ scope: "downloads", yes: true });
    expect(result.removed).toEqual([]);
    expect(bucket.objects.has(gone.original.key)).toBe(true);
    const full = await sync({ yes: true });
    expect(sorted(full.removed)).toEqual(sorted(allKeysOf(gone).slice(0, 4)));
  });
});

describe("download copies: S3 metadata", () => {
  it("AC-8.25: CopyObject copies the private original with attachment Content-Disposition, the 5-minute cache and the original Content-Type", async () => {
    const photo = makePhoto(1, {
      downloadable: true,
      original: { name: "台北 夜景 (1).JPG", ext: "jpg", mime: "image/jpeg", bytes: 7_200_000, key: "originals/2024/05/" + makePhoto(1).id + ".jpg" },
    });
    await syncedGallery([{ ...photo, downloadable: false }]);
    await save([photo]);

    await sync();

    const calls = s3.commandCalls(CopyObjectCommand);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.args[0].input).toEqual({
      Bucket: "test-bucket",
      Key: downloadKey(photo.original.key),
      CopySource: `test-bucket/${photo.original.key}`,
      MetadataDirective: "REPLACE",
      ContentDisposition: `attachment; filename="__ __ (1).JPG"; filename*=UTF-8''%E5%8F%B0%E5%8C%97%20%E5%A4%9C%E6%99%AF%20%281%29.JPG`,
      CacheControl: "public, max-age=300",
      ContentType: "image/jpeg",
    });
    // Same bytes as the original (the fake copies the body server-side).
    expect(bucket.objects.get(downloadKey(photo.original.key))?.body).toBe(bucket.objects.get(photo.original.key)?.body);
  });

  it("AC-8.26: the copy lives under downloads/, never under originals/, and a non-downloadable photo gets none", async () => {
    const list = photos(3, (n) => ({ downloadable: n === 0 }));
    await syncedGallery(list.map((p) => ({ ...p, downloadable: false })));
    await save(list);
    await sync();
    expect(downloadKeys()).toEqual([downloadKey((list[0] as Photo).original.key)]);
    for (const key of bucket.copied) expect(key.startsWith("downloads/")).toBe(true);
  });
});
