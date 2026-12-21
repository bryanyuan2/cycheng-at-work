import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import {
  aliasesDocument,
  buildIndex,
  configDocument,
  indexDocument,
  parseWith,
  configSchema,
  photoSchema,
  photosDocumentFor,
  photosFileName,
  yearFromPhotosFileName,
} from "@gallery/shared";
import type { Aliases, Config, LedgerEntry, Photo } from "@gallery/shared";
import { appendLedgerEntries, readJsonFile, readLedgerFile, writeFileAtomic, writeJsonFile } from "@gallery/shared/node";

export const LEDGER_FILE = "ledger.jsonl";
export const INDEX_FILE = "index.json";
export const CONFIG_FILE = "config.json";
export const ALIASES_FILE = "aliases.json";
/** In the cache directory: a year change in progress (see saveRecord in upload.ts). */
export const PENDING_MOVE_FILE = "pending-move.json";

/** Everything the upload command reads from data/. */
export interface DataSnapshot {
  config: Config;
  aliases: Aliases;
  ledger: LedgerEntry[];
  photos: Map<string, Photo>;
  /** Ids found in more than one year file, with those years; `photos` holds the later file's copy. */
  duplicates: Map<string, number[]>;
}

export async function loadData(dataDir: string): Promise<DataSnapshot> {
  const configPath = join(dataDir, CONFIG_FILE);
  const aliasesPath = join(dataDir, ALIASES_FILE);
  const config = existsSync(configPath)
    ? await readJsonFile(configPath, configDocument)
    : parseWith(configSchema, {}, configPath);
  const aliases = existsSync(aliasesPath) ? await readJsonFile(aliasesPath, aliasesDocument) : {};
  const { entries } = await readLedgerFile(join(dataDir, LEDGER_FILE));
  const photos = new Map<string, Photo>();
  const duplicates = new Map<string, number[]>();
  const names = existsSync(dataDir) ? await readdir(dataDir) : [];
  for (const name of names.sort()) {
    const year = yearFromPhotosFileName(name);
    if (year === undefined) continue;
    for (const photo of await readJsonFile(join(dataDir, name), photosDocumentFor(year))) {
      const previous = photos.get(photo.id);
      if (previous) duplicates.set(photo.id, [...(duplicates.get(photo.id) ?? [previous.year]), year]);
      photos.set(photo.id, photo);
    }
  }
  return { config, aliases, ledger: entries, photos, duplicates };
}

/** Rewrites photos-<year>.json from the in-memory records (atomic, canonical order). */
export async function writeYear(dataDir: string, photos: ReadonlyMap<string, Photo>, year: number): Promise<void> {
  const records = [...photos.values()].filter((p) => p.year === year);
  const path = join(dataDir, photosFileName(year));
  if (records.length === 0) {
    await rm(path, { force: true });
    return;
  }
  await mkdir(dataDir, { recursive: true });
  await writeJsonFile(path, records, photosDocumentFor(year));
}

export async function appendLedger(dataDir: string, entries: readonly LedgerEntry[]): Promise<void> {
  await mkdir(dataDir, { recursive: true });
  await appendLedgerEntries(join(dataDir, LEDGER_FILE), entries);
}

/** Recomputes data/index.json from every record with buildIndex(). */
export async function writeIndex(dataDir: string, photos: ReadonlyMap<string, Photo>, config: Config): Promise<void> {
  await mkdir(dataDir, { recursive: true });
  await writeJsonFile(join(dataDir, INDEX_FILE), buildIndex([...photos.values()], config), indexDocument);
}

/** A record moving to another year file: written before the two year files, removed after. */
export interface PendingMove {
  photo: Photo;
  fromYear: number;
}

export async function writePendingMove(cacheDir: string, move: PendingMove): Promise<void> {
  await mkdir(cacheDir, { recursive: true });
  await writeFileAtomic(join(cacheDir, PENDING_MOVE_FILE), `${JSON.stringify(move)}\n`);
}

export async function readPendingMove(cacheDir: string): Promise<PendingMove | undefined> {
  const path = join(cacheDir, PENDING_MOVE_FILE);
  if (!existsSync(path)) return undefined;
  const raw = JSON.parse(await readFile(path, "utf8")) as { photo?: unknown; fromYear?: unknown };
  if (typeof raw.fromYear !== "number" || !Number.isInteger(raw.fromYear)) throw new Error(`${path}: invalid fromYear`);
  return { photo: parseWith(photoSchema, raw.photo, path), fromYear: raw.fromYear };
}

export async function clearPendingMove(cacheDir: string): Promise<void> {
  await rm(join(cacheDir, PENDING_MOVE_FILE), { force: true });
}
