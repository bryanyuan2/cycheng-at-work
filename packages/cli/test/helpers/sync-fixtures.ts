// Synthetic photo data and an in-memory bucket for sync tests (docs/testing.md). No real photos.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { CopyObjectCommand, DeleteObjectCommand, HeadObjectCommand, ListObjectsV2Command, NoSuchKey, NotFound, S3Client } from "@aws-sdk/client-s3";
import type { ListObjectsV2CommandOutput } from "@aws-sdk/client-s3";
import type { AwsClientStub } from "aws-sdk-client-mock";
import {
  DERIVATIVE_SIZES,
  derivativeKey,
  deriveYear,
  groupPhotosByYear,
  originalKey,
  photosDocumentFor,
  photosFileName,
  syncStateDocument,
} from "@gallery/shared";
import type { LedgerEntry, Photo, SyncState } from "@gallery/shared";
import { appendLedgerEntries, md5Bytes, writeJsonFile } from "@gallery/shared/node";

export function syncPhotoId(n: number | string): string {
  return md5Bytes(`sync-photo-${n}`);
}

export function makePhoto(n: number, overrides: Partial<Photo> = {}): Photo {
  const id = overrides.id ?? syncPhotoId(n);
  const takenAt = overrides.takenAt ?? `2024-0${1 + (n % 9)}-1${n % 10}T10:20:30+08:00`;
  const dateSource = overrides.dateSource ?? "exif";
  return {
    id,
    takenAt,
    // An undated photo (dateSource "file") has no year (W4.91).
    ...(dateSource === "file" ? {} : { year: deriveYear(takenAt) }),
    dateSource,
    width: 6000,
    height: 4000,
    exif: {},
    original: { name: `IMG_${String(n).padStart(4, "0")}.JPG`, ext: "jpg", mime: "image/jpeg", bytes: 1000 + n, key: originalKey(id, "jpg", takenAt) },
    source: "direct",
    sizes: { thumb: { width: 480, height: 320 }, medium: { width: 1200, height: 800 }, large: { width: 2048, height: 1365 } },
    title: "",
    description: "",
    tags: [],
    hidden: false,
    uploadedAt: "2026-01-02T03:04:05.000Z",
    downloadable: false,
    license: "by-nc-sa",
    ...overrides,
  };
}

export function ledgerEntry(photo: Photo, status: LedgerEntry["status"] = "done"): LedgerEntry {
  return { md5: photo.id, file: photo.original.name, bytes: photo.original.bytes, key: photo.original.key, status, at: "2026-01-02T03:04:05.000Z", v: 1 };
}

/** Writes photos-YYYY.json files (canonical, as the admin tool saves them). Empty years are not written. */
export async function writePhotoFiles(dataDir: string, photos: readonly Photo[]): Promise<void> {
  mkdirSync(dataDir, { recursive: true });
  for (const [year, list] of groupPhotosByYear(photos)) await writeJsonFile(join(dataDir, photosFileName(year)), list, photosDocumentFor(year));
}

export async function appendLedger(dataDir: string, entries: readonly LedgerEntry[]): Promise<void> {
  mkdirSync(dataDir, { recursive: true });
  await appendLedgerEntries(join(dataDir, "ledger.jsonl"), entries);
}

export async function writeSnapshot(dataDir: string, state: SyncState): Promise<void> {
  await writeJsonFile(join(dataDir, ".sync-state.json"), state, syncStateDocument);
}

/** Snapshot recording each photo's current state, as a previous successful sync leaves it. */
export function snapshotFor(photos: readonly Photo[]): SyncState {
  return { v: 1, photos: Object.fromEntries(photos.map((p) => [p.id, { downloadable: p.downloadable, hidden: p.hidden, ignored: false }])) };
}

export interface FakeObject {
  body: string;
  contentType?: string;
  contentDisposition?: string;
  cacheControl?: string;
}

/** The objects upload leaves for a photo: the original and the three resized images. */
export function seedUploaded(bucket: Map<string, FakeObject>, photos: readonly Photo[]): void {
  for (const p of photos) {
    bucket.set(p.original.key, { body: `original-${p.id}`, contentType: p.original.mime });
    for (const size of DERIVATIVE_SIZES) bucket.set(derivativeKey(size, p.id), { body: `${size}-${p.id}`, contentType: "image/webp" });
  }
}

export interface FakeBucket {
  objects: Map<string, FakeObject>;
  /** Successful copies and deletes, in order, across runs. */
  copied: string[];
  deleted: string[];
  /** Every command's key (or prefix for listings), in order. */
  keysTouched: string[];
  /** Count of every command sent so far. */
  commands: () => number;
  /** Make the n-th command from now (1-based) throw; undefined turns failures off. */
  failAt: (n: number | undefined) => void;
  /** Make only the n-th delete from now throw. */
  failDeleteAt: (n: number | undefined) => void;
}

const PAGE = 2;

export function installSyncBucket(s3: AwsClientStub<S3Client>, objects: Map<string, FakeObject> = new Map()): FakeBucket {
  let count = 0;
  let failAfter: number | undefined;
  let deletes = 0;
  let failDelete: number | undefined;
  const bucket: FakeBucket = {
    objects,
    copied: [],
    deleted: [],
    keysTouched: [],
    commands: () => count,
    failAt: (n) => {
      failAfter = n === undefined ? undefined : count + n;
    },
    failDeleteAt: (n) => {
      failDelete = n === undefined ? undefined : deletes + n;
    },
  };
  const step = (key: string): void => {
    count++;
    bucket.keysTouched.push(key);
    if (failAfter !== undefined && count === failAfter) throw new Error(`injected failure on command ${count}`);
  };
  s3.on(HeadObjectCommand).callsFake((input: HeadObjectCommand["input"]) => {
    const key = input.Key ?? "";
    step(key);
    if (!objects.has(key)) throw new NotFound({ message: "Not Found", $metadata: { httpStatusCode: 404 } });
    return {};
  });
  s3.on(CopyObjectCommand).callsFake((input: CopyObjectCommand["input"]) => {
    const key = input.Key ?? "";
    step(key);
    const copySource = input.CopySource ?? "";
    const sourceKey = decodeURIComponent(copySource.slice(copySource.indexOf("/") + 1));
    const source = objects.get(sourceKey);
    if (!source) throw new NoSuchKey({ message: "NoSuchKey", $metadata: { httpStatusCode: 404 } });
    const copy: FakeObject = { body: source.body };
    if (input.ContentType) copy.contentType = input.ContentType;
    if (input.ContentDisposition) copy.contentDisposition = input.ContentDisposition;
    if (input.CacheControl) copy.cacheControl = input.CacheControl;
    objects.set(key, copy);
    bucket.copied.push(key);
    return {};
  });
  s3.on(DeleteObjectCommand).callsFake((input: DeleteObjectCommand["input"]) => {
    const key = input.Key ?? "";
    step(key);
    deletes++;
    if (failDelete !== undefined && deletes === failDelete) throw new Error(`injected failure on delete ${deletes}`);
    objects.delete(key);
    bucket.deleted.push(key);
    return {};
  });
  s3.on(ListObjectsV2Command).callsFake((input: ListObjectsV2Command["input"]): Partial<ListObjectsV2CommandOutput> => {
    step(input.Prefix ?? "");
    const all = [...objects.keys()].filter((k) => k.startsWith(input.Prefix ?? "")).sort();
    const start = input.ContinuationToken ? Number(input.ContinuationToken) : 0;
    const next = start + PAGE;
    return {
      Contents: all.slice(start, next).map((Key) => ({ Key })),
      IsTruncated: next < all.length,
      ...(next < all.length ? { NextContinuationToken: String(next) } : {}),
    };
  });
  return bucket;
}

export function newClient(): S3Client {
  return new S3Client({ region: "us-east-1" });
}

/** `list[index]`, failing the test instead of hiding a possible `undefined` behind a cast. */
export function at<T>(list: readonly T[], index: number): T {
  const item = list[index];
  if (item === undefined) throw new Error(`no item at index ${String(index)} (length ${String(list.length)})`);
  return item;
}
