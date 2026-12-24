// Loading data/ and saving edits: diff preview, backups, atomic writes and ledger updates. Node only.
// Never touches the network or S3.

import { readdir, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import {
  aliasesDocument,
  aliasesSchema,
  buildIndex,
  COMMON_TAGS_FILE,
  commonTagsDocument,
  commonTagsSchema,
  configDocument,
  configSchema,
  compareYearKeys,
  groupPhotosByYear,
  indexDocument,
  isMd5,
  LEDGER_VERSION,
  normalizeTags,
  parseWith,
  photoSchema,
  photosDocumentFor,
  photosFileName,
  photoYearKey,
  withDerivedYear,
  yearFromPhotosFileName,
} from "@gallery/shared";
import type { Aliases, CommonTags, Config, GalleryIndex, LedgerEntry, Photo, YearKey } from "@gallery/shared";
import { appendLedgerEntries, backupFile, md5Bytes, parseDocument, serializeDocument, writeFileAtomic } from "@gallery/shared/node";
import { DEFAULT_KEEP_BACKUPS, pruneBackups } from "./backups.ts";
import { diffFields } from "./diff.ts";
import type { AliasChange, CommonTagChange, FileChange, PhotoChange, SavePreview } from "./diff.ts";
import type { SaveRequest } from "./editor-data.ts";
import { SaveError } from "./errors.ts";

export const ALIASES_FILE = "aliases.json";
export { COMMON_TAGS_FILE };
export const CONFIG_FILE = "config.json";
export const INDEX_FILE = "index.json";
export const LEDGER_FILE = "ledger.jsonl";
export const BACKUP_DIR = ".backup";

/** What GET /api/data returns. */
export interface LoadedData {
  /** Hash of the editable data files; a save based on an older revision is refused. */
  revision: string;
  photos: Photo[];
  aliases: Aliases;
  /** data/common-tags.json; empty when the file does not exist. */
  commonTags: CommonTags;
  config: Config;
}

interface DiskState {
  revision: string;
  /** Raw text of every existing data file the admin tool may rewrite, by file name. */
  texts: Map<string, string>;
  photos: Map<string, Photo>;
  aliases: Aliases;
  commonTags: CommonTags;
  config: Config;
  index: GalleryIndex | undefined;
}

async function readOptional(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw err;
  }
}

async function readDisk(dataDir: string): Promise<DiskState> {
  const names = (await readdir(dataDir)).sort();
  const texts = new Map<string, string>();
  const photos = new Map<string, Photo>();
  for (const name of names) {
    const year = yearFromPhotosFileName(name);
    if (year === undefined) continue;
    const path = join(dataDir, name);
    const text = await readFile(path, "utf8");
    texts.set(name, text);
    for (const p of parseDocument(text, photosDocumentFor(year), path)) photos.set(p.id, p);
  }
  const aliasesText = await readOptional(join(dataDir, ALIASES_FILE));
  const aliases = aliasesText === undefined ? {} : parseDocument(aliasesText, aliasesDocument, join(dataDir, ALIASES_FILE));
  if (aliasesText !== undefined) texts.set(ALIASES_FILE, aliasesText);
  const commonPath = join(dataDir, COMMON_TAGS_FILE);
  const commonText = await readOptional(commonPath);
  const commonTags = commonText === undefined ? [] : parseDocument(commonText, commonTagsDocument, commonPath);
  if (commonText !== undefined) texts.set(COMMON_TAGS_FILE, commonText);
  const configText = await readOptional(join(dataDir, CONFIG_FILE));
  const config =
    configText === undefined ? parseWith(configSchema, {}, CONFIG_FILE) : parseDocument(configText, configDocument, join(dataDir, CONFIG_FILE));
  const indexText = await readOptional(join(dataDir, INDEX_FILE));
  const index = indexText === undefined ? undefined : parseDocument(indexText, indexDocument, join(dataDir, INDEX_FILE));
  if (indexText !== undefined) texts.set(INDEX_FILE, indexText);

  const revisionInput = [...texts]
    .filter(([name]) => name !== INDEX_FILE)
    .map(([name, text]) => `${name}\0${text}\0`)
    .join("");
  const revision = md5Bytes(`${revisionInput}${CONFIG_FILE}\0${configText ?? ""}`);
  return { revision, texts, photos, aliases, commonTags, config, index };
}

/** Reads every photos-YYYY.json and photos-unknown.json, aliases.json, common-tags.json and config.json in `dataDir`. Works fully offline. */
export async function loadData(dataDir: string): Promise<LoadedData> {
  const disk = await readDisk(dataDir);
  return { revision: disk.revision, photos: groupedList(disk.photos), aliases: disk.aliases, commonTags: disk.commonTags, config: disk.config };
}

function groupedList(photos: Map<string, Photo>): Photo[] {
  return [...groupPhotosByYear([...photos.values()]).values()].flat();
}

/** Validates an untrusted request body (from the HTTP API). Throws SchemaValidationError or SaveError. */
export function parseSaveRequest(body: unknown): SaveRequest {
  if (typeof body !== "object" || body === null) throw new SaveError("invalid-request", "body must be an object");
  const b = body as Record<string, unknown>;
  if (typeof b.revision !== "string") throw new SaveError("invalid-request", "revision must be a string");
  if (!Array.isArray(b.photos)) throw new SaveError("invalid-request", "photos must be an array");
  if (!Array.isArray(b.deleted) || !b.deleted.every((d): d is string => typeof d === "string" && isMd5(d))) {
    throw new SaveError("invalid-request", "deleted must be an array of photo ids");
  }
  const photos = b.photos.map((p, i) => parseWith(photoSchema, p, `photos[${i}]`));
  const aliases = parseWith(aliasesSchema, b.aliases, "aliases");
  const commonTags = parseWith(commonTagsSchema, b.commonTags, "commonTags");
  return { revision: b.revision, photos, deleted: [...b.deleted], aliases, commonTags };
}

interface Plan {
  revision: string;
  preview: SavePreview;
  /** New text per file name; `null` deletes the file. Only files whose bytes change. */
  writes: Map<string, string | null>;
  ledger: LedgerEntry[];
}

function ledgerEntriesFor(photo: Photo, at: string): LedgerEntry[] {
  const entries: LedgerEntry[] = [
    { md5: photo.id, file: photo.original.name, bytes: photo.original.bytes, key: photo.original.key, status: "ignored", at, v: LEDGER_VERSION },
  ];
  const c = photo.companion;
  if (c) entries.push({ md5: c.md5, file: c.name, bytes: c.bytes, key: c.key, status: "ignored", at, v: LEDGER_VERSION });
  return entries;
}

function commonTagChanges(before: readonly string[], after: readonly string[]): CommonTagChange[] {
  const b = new Set(before);
  const a = new Set(after);
  const out: CommonTagChange[] = [];
  for (const tag of [...new Set([...before, ...after])].sort()) {
    if (a.has(tag) && !b.has(tag)) out.push({ tag, action: "add" });
    else if (b.has(tag) && !a.has(tag)) out.push({ tag, action: "remove" });
  }
  return out;
}

function aliasChanges(before: Aliases, after: Aliases): AliasChange[] {
  const tags = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();
  const out: AliasChange[] = [];
  for (const tag of tags) {
    const b = before[tag];
    const a = after[tag];
    if (JSON.stringify(b) === JSON.stringify(a)) continue;
    const change: AliasChange = { tag };
    if (b) change.before = [...b];
    if (a) change.after = [...a];
    out.push(change);
  }
  return out;
}

async function plan(dataDir: string, request: SaveRequest, now: Date): Promise<Plan> {
  const disk = await readDisk(dataDir);
  if (request.revision !== disk.revision) {
    throw new SaveError("conflict", "data files changed on disk since they were loaded; reload first");
  }

  // Completeness: every photo on disk is either kept (possibly edited) or deleted, and nothing new appears.
  const seen = new Set<string>();
  for (const id of [...request.photos.map((p) => p.id), ...request.deleted]) {
    if (seen.has(id)) throw new SaveError("invalid-request", `photo ${id} appears twice`);
    if (!disk.photos.has(id)) throw new SaveError("unknown-photo", `photo ${id} is not in the data files`);
    seen.add(id);
  }
  if (seen.size !== disk.photos.size) throw new SaveError("missing-photo", "the request does not cover every photo");

  // Normalize: aliases become canonical tags; the year always follows takenAt and dateSource
  // (none for an undated photo, which lives in photos-unknown.json).
  const aliases = parseWith(aliasesSchema, request.aliases, "aliases");
  const next = new Map<string, Photo>();
  for (const p of request.photos) {
    next.set(p.id, parseWith(photoSchema, withDerivedYear({ ...p, tags: normalizeTags(p.tags, aliases) }), `photo ${p.id}`));
  }

  const writes = new Map<string, string | null>();
  const files: FileChange[] = [];
  const consider = (file: string, text: string | null) => {
    const old = disk.texts.get(file);
    if (text === null) {
      if (old === undefined) return;
      writes.set(file, null);
      files.push({ file, action: "delete" });
    } else if (old !== text) {
      writes.set(file, text);
      files.push({ file, action: old === undefined ? "create" : "update" });
    }
  };

  // Year files and photos-unknown.json; a file left empty is deleted.
  const byYear = groupPhotosByYear([...next.values()]);
  const years = new Set<YearKey>(byYear.keys());
  for (const p of disk.photos.values()) years.add(photoYearKey(p));
  for (const year of [...years].sort(compareYearKeys)) {
    const list = byYear.get(year);
    const file = photosFileName(year);
    consider(file, list ? serializeDocument(list, photosDocumentFor(year), join(dataDir, file)) : null);
  }

  // Aliases: never create an empty aliases.json that did not exist.
  const aliasesText = serializeDocument(aliases, aliasesDocument, join(dataDir, ALIASES_FILE));
  if (disk.texts.has(ALIASES_FILE) || Object.keys(aliases).length > 0) consider(ALIASES_FILE, aliasesText);

  // Common tags: canonical (aliases resolved) and sorted; never create an empty file that did not exist.
  const commonTags = normalizeTags(parseWith(commonTagsSchema, request.commonTags, "commonTags"), aliases);
  const commonPath = join(dataDir, COMMON_TAGS_FILE);
  if (disk.texts.has(COMMON_TAGS_FILE) || commonTags.length > 0) {
    consider(COMMON_TAGS_FILE, serializeDocument(commonTags, commonTagsDocument, commonPath));
  }

  // Derived summary.
  const index = buildIndex([...next.values()], disk.config);
  consider(INDEX_FILE, serializeDocument(index, indexDocument, join(dataDir, INDEX_FILE)));

  // Ledger: deleted photos become ignored.
  const at = now.toISOString();
  const ledger = [...request.deleted].sort().flatMap((id) => ledgerEntriesFor(disk.photos.get(id) as Photo, at));
  if (ledger.length > 0) files.push({ file: LEDGER_FILE, action: "append" });

  const photos: PhotoChange[] = [];
  for (const before of groupedList(disk.photos)) {
    const after = next.get(before.id);
    if (!after) {
      photos.push({ id: before.id, kind: "deleted", fromYear: photoYearKey(before), fields: [] });
      continue;
    }
    const fields = diffFields(before, after);
    if (fields.length > 0) photos.push({ id: before.id, kind: "modified", fromYear: photoYearKey(before), toYear: photoYearKey(after), fields });
  }

  files.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
  const preview: SavePreview = {
    files,
    photos,
    aliases: aliasChanges(disk.aliases, aliases),
    commonTags: commonTagChanges(disk.commonTags, commonTags),
    index: diffFields(disk.index ?? {}, index),
    ledger,
  };
  return { revision: disk.revision, preview, writes, ledger };
}

/** Computes what a save would change, without writing anything. */
export async function previewSave(dataDir: string, request: SaveRequest, now = new Date()): Promise<SavePreview> {
  return (await plan(dataDir, request, now)).preview;
}

export interface SaveOptions {
  /** Backups kept per data file in data/.backup/; default DEFAULT_KEEP_BACKUPS. */
  keepBackups?: number;
  now?: Date;
  /** Test hook: runs after the save is planned, before the files are checked again and written. */
  afterPlan?: () => Promise<void> | void;
}

export interface SaveResult {
  preview: SavePreview;
  /** The data as now on disk, with its new revision. */
  data: LoadedData;
}

/**
 * Writes the request: backs up every file it changes to data/.backup/ (keeping the latest N per file),
 * writes each file atomically, then appends ledger lines for deleted photos.
 * The bytes written are exactly the ones the preview was computed from.
 */
export async function saveData(dataDir: string, request: SaveRequest, options: SaveOptions = {}): Promise<SaveResult> {
  const now = options.now ?? new Date();
  const keep = options.keepBackups ?? DEFAULT_KEEP_BACKUPS;
  const { revision, preview, writes, ledger } = await plan(dataDir, request, now);
  await options.afterPlan?.();
  // Another writer (an `npm run upload` adding photos) may have changed the files while the save
  // was planned: check again right before writing, so its records are never overwritten.
  if ((await readDisk(dataDir)).revision !== revision) {
    throw new SaveError("conflict", "data files changed on disk while saving; reload first");
  }
  const backupDir = join(dataDir, BACKUP_DIR);

  const backedUp: string[] = [];
  for (const [file, text] of writes) {
    const path = join(dataDir, file);
    if (preview.files.some((f) => f.file === file && f.action !== "create")) {
      await backupFile(path, backupDir, now);
      backedUp.push(file);
    }
    if (text === null) await rm(path, { force: true });
    else await writeFileAtomic(path, text);
  }
  // The ledger is the done marker: appended only after every JSON write succeeded.
  if (ledger.length > 0) await appendLedgerEntries(join(dataDir, LEDGER_FILE), ledger);
  for (const file of backedUp) await pruneBackups(backupDir, file, keep);

  return { preview, data: await loadData(dataDir) };
}
