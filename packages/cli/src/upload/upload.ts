import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import type { S3Client } from "@aws-sdk/client-s3";
import {
  LEDGER_VERSION,
  deriveYear,
  extensionOf,
  isMd5,
  normalizeTags,
  originalKey,
  photosFileName,
  photoYearKey,
  withDerivedYear,
} from "@gallery/shared";
import type { LedgerEntry, LedgerStatus, Photo, YearKey } from "@gallery/shared";
import { latestByMd5, md5Bytes } from "@gallery/shared/node";
import { appendLedger, clearPendingMove, loadData, readPendingMove, writeIndex, writePendingMove, writeYear } from "./data.ts";
import type { DataSnapshot } from "./data.ts";
import { classifyFile, hasMime, isSupported, mimeOf, unsupportedReason } from "./formats.ts";
import { readImageExif, renderDerivatives } from "./image.ts";
import type { ImageKind, ProcessedImage } from "./image.ts";
import { buildMeta } from "./metadata.ts";
import type { PhotoMeta } from "./metadata.ts";
import { scanFolder } from "./scan.ts";
import { PhotoStore } from "./store.ts";

export interface UploadOptions {
  /** Folder to scan recursively. */
  folder: string;
  /** The gallery's data/ directory. */
  dataDir: string;
  /** The local cache directory (.cache); thumbs are copied to <cacheDir>/thumbs/<id>.webp. */
  cacheDir: string;
  /** S3 bucket name; required unless dryRun. */
  bucket?: string;
  dryRun?: boolean;
  retryFailed?: boolean;
  force?: boolean;
  regenThumbs?: boolean;
  refreshMeta?: boolean;
  /** Limits --regen-thumbs and --refresh-meta to these photo ids. */
  ids?: readonly string[];
  /** Tags given to newly added photos (resolved through the alias table). */
  tags?: readonly string[];
}

/**
 * Local writes of the commit phase. They are separate so tests can simulate a crash between
 * the S3 upload, the photo record and the ledger (AC-3.4, AC-6.10).
 */
export interface UploadSteps {
  writeYear: (dataDir: string, photos: ReadonlyMap<string, Photo>, year: YearKey) => Promise<void>;
  appendLedger: (dataDir: string, entries: readonly LedgerEntry[]) => Promise<void>;
}

export interface UploadDeps {
  /** S3 client, always supplied by the caller (never created here). Required unless dryRun. */
  s3?: S3Client;
  now?: () => Date;
  log?: (line: string) => void;
  steps?: Partial<UploadSteps>;
}

export type UploadMode = "upload" | "regen-thumbs" | "refresh-meta";

export interface FileItem {
  /** Path relative to the scanned folder. */
  file: string;
  id?: string;
  reason?: string;
}

export interface UploadResult {
  mode: UploadMode;
  dryRun: boolean;
  /** New photos (dry run: would be added). */
  added: FileItem[];
  /** Existing photos reprocessed by --force, --regen-thumbs or --refresh-meta. */
  updated: FileItem[];
  /** Already done (ledger), or the same content twice in this folder. */
  duplicates: FileItem[];
  /** Deleted in the admin tool (ledger status ignored); never uploaded again. */
  ignored: FileItem[];
  /** Failed in an earlier run; rerun them with --retry-failed. */
  previouslyFailed: FileItem[];
  /** --regen-thumbs / --refresh-meta on a file that has no photo record yet. */
  notUploaded: FileItem[];
  unsupported: FileItem[];
  failed: FileItem[];
}

export class UsageError extends Error {
  override name = "UsageError";
}

function modeOf(options: UploadOptions): UploadMode {
  if (options.regenThumbs) return "regen-thumbs";
  if (options.refreshMeta) return "refresh-meta";
  return "upload";
}

function validate(options: UploadOptions, deps: UploadDeps): void {
  if (options.regenThumbs && options.refreshMeta) throw new UsageError("--regen-thumbs and --refresh-meta cannot be combined");
  const special = options.regenThumbs || options.refreshMeta;
  if (special && (options.force || options.retryFailed || options.tags?.length)) {
    throw new UsageError("--force, --retry-failed and --tags apply only to a normal upload");
  }
  if (options.ids && !special) throw new UsageError("--ids needs --regen-thumbs or --refresh-meta");
  for (const id of options.ids ?? []) if (!isMd5(id)) throw new UsageError(`not a photo id: ${id}`);
  if (!options.dryRun && (!deps.s3 || !options.bucket)) throw new UsageError("an S3 client and bucket are required");
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function withGeo(photo: Photo, geo: Photo["geo"]): Photo {
  const copy: Photo = { ...photo };
  if (geo) copy.geo = geo;
  else delete copy.geo;
  return copy;
}

/** Applies freshly read metadata; a manually set date is never overwritten. */
function applyMeta(photo: Photo, meta: PhotoMeta): Photo {
  const dated =
    photo.dateSource === "manual"
      ? photo
      : withDerivedYear({ ...photo, takenAt: meta.takenAt, dateSource: meta.dateSource });
  return withGeo({ ...dated, exif: meta.exif }, meta.geo);
}

function applyImage(photo: Photo, image: ProcessedImage): Photo {
  return { ...photo, width: image.width, height: image.height, source: image.source, sizes: sizesOf(image) };
}

function sizesOf(image: ProcessedImage): Photo["sizes"] {
  const pick = (size: "thumb" | "medium" | "large"): { width: number; height: number } => {
    const d = image.derivatives.find((x) => x.size === size);
    if (!d) throw new Error(`missing ${size} image`);
    return { width: d.width, height: d.height };
  };
  return { thumb: pick("thumb"), medium: pick("medium"), large: pick("large") };
}

interface Run {
  options: UploadOptions;
  data: DataSnapshot;
  store: PhotoStore | undefined;
  steps: UploadSteps;
  now: () => Date;
  log: (line: string) => void;
  result: UploadResult;
}

async function cacheThumb(run: Run, id: string, image: ProcessedImage): Promise<void> {
  const thumb = image.derivatives.find((d) => d.size === "thumb");
  if (!thumb) return;
  const dir = join(run.options.cacheDir, "thumbs");
  await mkdir(dir, { recursive: true });
  const target = join(dir, `${id}.webp`);
  const temp = `${target}.${process.pid}.tmp`;
  await writeFile(temp, thumb.data);
  await rename(temp, target);
}

async function uploadDerivatives(store: PhotoStore, id: string, image: ProcessedImage): Promise<void> {
  for (const d of image.derivatives) await store.putDerivative(d.size, id, d.data);
}

/**
 * Stores a record and rewrites its year file (and the old one when the year changed).
 * A year change touches two files, so it is first written to a pending-move journal in the
 * cache; a crash between the two writes is completed from that journal by the next run.
 */
async function saveRecord(run: Run, photo: Photo, previousYear: YearKey | undefined): Promise<void> {
  const { dataDir, cacheDir } = run.options;
  const year = photoYearKey(photo);
  const moved = previousYear !== undefined && previousYear !== year;
  if (moved) await writePendingMove(cacheDir, { photo, fromYear: previousYear });
  run.data.photos.set(photo.id, photo);
  await run.steps.writeYear(dataDir, run.data.photos, year);
  if (moved) {
    await run.steps.writeYear(dataDir, run.data.photos, previousYear);
    await clearPendingMove(cacheDir);
  }
}

/**
 * Finishes a year change interrupted by a crash, then refuses to run while any record is
 * still in two year files: which copy is right cannot be told, and rewriting either file
 * would silently drop the other.
 */
async function repairMoves(run: Run, dryRun: boolean): Promise<void> {
  const { data, options } = run;
  const move = await readPendingMove(options.cacheDir);
  if (move) {
    const years = data.duplicates.get(move.photo.id);
    // Only while the half-done move is still on disk: a later edit (admin tool) wins over the journal.
    if (years) {
      run.log(`warning: completing an interrupted move of ${move.photo.id} to ${String(photoYearKey(move.photo))}`);
      data.photos.set(move.photo.id, move.photo);
      data.duplicates.delete(move.photo.id);
      if (!dryRun) {
        for (const year of new Set([photoYearKey(move.photo), move.fromYear, ...years])) await run.steps.writeYear(options.dataDir, data.photos, year);
      }
    }
    if (!dryRun) await clearPendingMove(options.cacheDir);
  }
  if (data.duplicates.size > 0) {
    const list = [...data.duplicates].map(([id, years]) => `${id} (${years.map((y) => photosFileName(y)).join(", ")})`);
    throw new Error(`records found in more than one year file; keep one copy of each and rerun: ${list.join("; ")}`);
  }
}

function ledgerEntry(run: Run, md5: string, file: string, bytes: number, key: string, status: LedgerStatus, error?: string): LedgerEntry {
  const entry: LedgerEntry = { md5, file, bytes, key, status, at: run.now().toISOString(), v: LEDGER_VERSION };
  if (error !== undefined) entry.error = error;
  return entry;
}

interface Candidate {
  file: string;
  kind: ImageKind;
  ext: string;
  bytes: Uint8Array;
  md5: string;
  mtime: Date;
  size: number;
}

/** Full processing of a new (or --force / --retry-failed) photo. */
async function addPhoto(run: Run, c: Candidate, latest: LedgerEntry | undefined): Promise<void> {
  const { data, result } = run;
  const store = run.store;
  if (!store) throw new Error("no S3 store");
  const existing = data.photos.get(c.md5);
  const meta = buildMeta(await readImageExif(c.bytes, c.kind, c.ext), c.mtime);
  // Path reuse order (FR-6): the record's original.key, the ledger key, an existing S3 object,
  // and only then a new path from the date taken. A path never changes once uploaded.
  let key = existing?.original.key ?? latest?.key;
  // The extension stored in the record must match the key's (shared schema). An existing record's
  // key and extension are authoritative and never change. A key reused by MD5 from the ledger or
  // S3 can be spelled differently from this file (.jpeg vs .jpg, .heif vs .heic): the same bytes,
  // so the key's extension is kept.
  let ext = existing?.original.ext ?? c.ext;
  let photo: Photo;
  try {
    if (!existing) {
      key ??= (await store.existingOriginalKeys()).get(c.md5) ?? originalKey(c.md5, c.ext, meta.takenAt);
      const keyExt = extensionOf(key);
      if (keyExt !== c.ext) {
        if (hasMime(keyExt)) ext = keyExt;
        else key = originalKey(c.md5, c.ext, meta.takenAt);
      }
    }
    if (key === undefined) throw new Error("no original key");
    const image = await renderDerivatives(c.bytes, c.kind);
    await uploadDerivatives(store, c.md5, image);
    await store.putOriginal(key, c.bytes, existing?.original.mime ?? mimeOf(ext), c.md5);
    await cacheThumb(run, c.md5, image);
    const fresh: Photo = withGeo(
      {
        id: c.md5,
        takenAt: meta.takenAt,
        // No year for a photo without an EXIF date: it goes to photos-unknown.json (AC-4.11).
        ...(meta.dateSource === "file" ? {} : { year: deriveYear(meta.takenAt) }),
        dateSource: meta.dateSource,
        width: image.width,
        height: image.height,
        exif: meta.exif,
        original: { name: basename(c.file), ext, mime: mimeOf(ext), bytes: c.size, key },
        source: image.source,
        sizes: sizesOf(image),
        title: "",
        description: "",
        tags: normalizeTags(run.options.tags ?? [], data.aliases),
        hidden: false,
        uploadedAt: run.now().toISOString(),
        downloadable: true,
        license: data.config.defaultLicense,
      },
      meta.geo,
    );
    // A record left by an interrupted run keeps its edits; only derived fields are refreshed.
    photo = existing ? applyImage(applyMeta(existing, meta), image) : fresh;
  } catch (error) {
    const message = errorText(error);
    run.log(`failed: ${c.file}: ${message}`);
    result.failed.push({ file: c.file, id: c.md5, reason: message });
    // A photo that is already uploaded (--force, or --retry-failed after an earlier done entry)
    // keeps its done state: a failed entry would make latestByMd5 treat it as never uploaded.
    if (existing || latest?.status === "done") return;
    const failedKey = key ?? originalKey(c.md5, c.ext, meta.takenAt);
    await run.steps.appendLedger(run.options.dataDir, [ledgerEntry(run, c.md5, c.file, c.size, failedKey, "failed", message)]);
    return;
  }
  // Commit: the record, then the ledger last as the "done" marker (FR-3). Local write errors
  // are not per-photo failures; they stop the run, and a rerun picks the photo up again.
  await saveRecord(run, photo, existing && photoYearKey(existing));
  await run.steps.appendLedger(run.options.dataDir, [ledgerEntry(run, c.md5, c.file, c.size, key, "done")]);
  (latest?.status === "done" ? result.updated : result.added).push({ file: c.file, id: c.md5 });
}

async function regenerate(run: Run, c: Candidate, photo: Photo): Promise<Photo> {
  const store = run.store;
  if (!store) throw new Error("no S3 store");
  const image = await renderDerivatives(c.bytes, c.kind);
  await uploadDerivatives(store, c.md5, image);
  await cacheThumb(run, c.md5, image);
  return applyImage(photo, image);
}

async function refresh(c: Candidate, photo: Photo): Promise<Photo> {
  return applyMeta(photo, buildMeta(await readImageExif(c.bytes, c.kind, c.ext), c.mtime));
}

/** --regen-thumbs / --refresh-meta on a photo that is already uploaded. */
async function updatePhoto(run: Run, c: Candidate, photo: Photo, mode: UploadMode): Promise<void> {
  let next: Photo;
  try {
    next = mode === "regen-thumbs" ? await regenerate(run, c, photo) : await refresh(c, photo);
  } catch (error) {
    const message = errorText(error);
    run.log(`failed: ${c.file}: ${message}`);
    run.result.failed.push({ file: c.file, id: c.md5, reason: message });
    return;
  }
  await saveRecord(run, next, photoYearKey(photo));
  run.result.updated.push({ file: c.file, id: c.md5 });
}

/**
 * The upload command (FR-1): scan, deduplicate by MD5 against the ledger, read EXIF, resize,
 * upload to S3, write the photo record and append the ledger last. Also runs the
 * --regen-thumbs and --refresh-meta maintenance modes.
 */
export async function runUpload(options: UploadOptions, deps: UploadDeps = {}): Promise<UploadResult> {
  validate(options, deps);
  const mode = modeOf(options);
  const dryRun = options.dryRun ?? false;
  const result: UploadResult = {
    mode,
    dryRun,
    added: [],
    updated: [],
    duplicates: [],
    ignored: [],
    previouslyFailed: [],
    notUploaded: [],
    unsupported: [],
    failed: [],
  };
  const data = await loadData(options.dataDir);
  const run: Run = {
    options,
    data,
    store: !dryRun && deps.s3 && options.bucket ? new PhotoStore(deps.s3, options.bucket) : undefined,
    steps: { writeYear, appendLedger, ...deps.steps },
    now: deps.now ?? (() => new Date()),
    log: deps.log ?? (() => undefined),
    result,
  };
  await repairMoves(run, dryRun);
  const latest = latestByMd5(data.ledger);
  const ids = options.ids ? new Set(options.ids) : undefined;
  const seen = new Set<string>();

  for (const file of await scanFolder(options.folder)) {
    const kind = classifyFile(file);
    if (!isSupported(kind)) {
      const reason = unsupportedReason(kind);
      run.log(`warning: skipped as unsupported: ${file} (${reason})`);
      result.unsupported.push({ file, reason });
      continue;
    }
    const path = join(options.folder, file);
    let candidate: Candidate;
    try {
      const [bytes, info] = await Promise.all([readFile(path), stat(path)]);
      candidate = { file, kind, ext: extensionOf(file), bytes, md5: md5Bytes(bytes), mtime: info.mtime, size: info.size };
    } catch (error) {
      const message = errorText(error);
      run.log(`failed: ${file}: ${message}`);
      result.failed.push({ file, reason: message });
      continue;
    }
    const { md5 } = candidate;
    if (seen.has(md5)) {
      result.duplicates.push({ file, id: md5, reason: "same content as another file in this folder" });
      continue;
    }
    seen.add(md5);
    const entry = latest.get(md5);
    const item: FileItem = { file, id: md5 };

    if (mode !== "upload") {
      if (ids && !ids.has(md5)) continue;
      const photo = data.photos.get(md5);
      if (entry?.status === "ignored") result.ignored.push(item);
      else if (!photo || entry?.status !== "done") result.notUploaded.push(item);
      else if (dryRun) result.updated.push(item);
      else await updatePhoto(run, candidate, photo, mode);
      continue;
    }

    if (entry?.status === "ignored") {
      result.ignored.push(item);
    } else if (entry?.status === "done" && !options.force) {
      result.duplicates.push(item);
    } else if (entry?.status === "failed" && !options.retryFailed && !options.force) {
      result.previouslyFailed.push(item);
    } else if (dryRun) {
      (entry?.status === "done" ? result.updated : result.added).push(item);
    } else {
      await addPhoto(run, candidate, entry);
    }
  }

  if (!dryRun) await writeIndex(options.dataDir, data.photos, data.config);
  return result;
}
