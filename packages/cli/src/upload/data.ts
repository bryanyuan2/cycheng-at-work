import { existsSync } from "node:fs";
import { mkdir, readdir, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import {
  aliasesDocument,
  buildIndex,
  configDocument,
  indexDocument,
  parseWith,
  configSchema,
  photosDocumentFor,
  photosFileName,
  yearFromPhotosFileName,
} from "@gallery/shared";
import type { Aliases, Config, LedgerEntry, Photo } from "@gallery/shared";
import { appendLedgerEntries, readJsonFile, readLedgerFile, writeJsonFile } from "@gallery/shared/node";

export const LEDGER_FILE = "ledger.jsonl";
export const INDEX_FILE = "index.json";
export const CONFIG_FILE = "config.json";
export const ALIASES_FILE = "aliases.json";

/** Everything the upload command reads from data/. */
export interface DataSnapshot {
  config: Config;
  aliases: Aliases;
  ledger: LedgerEntry[];
  photos: Map<string, Photo>;
  /**
   * Years whose photos-YYYY.json still holds a stale copy of a record that is also in another
   * year file (left by a crash between the two writes of a year change). `photos` keeps the
   * copy from the most recently written file; rewriting these years removes the stale copies.
   */
  staleYears: number[];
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
  const written = new Map<string, number>();
  const stale = new Set<number>();
  const names = existsSync(dataDir) ? await readdir(dataDir) : [];
  for (const name of names.sort()) {
    const year = yearFromPhotosFileName(name);
    if (year === undefined) continue;
    const path = join(dataDir, name);
    const { mtimeMs } = await stat(path);
    for (const photo of await readJsonFile(path, photosDocumentFor(year))) {
      const previous = photos.get(photo.id);
      // The same id in two year files: saveRecord writes the new year first, so the copy in the
      // most recently written file wins (on a tie, the later file, as before).
      if (previous && (written.get(photo.id) ?? 0) > mtimeMs) {
        stale.add(year);
        continue;
      }
      if (previous) stale.add(previous.year);
      photos.set(photo.id, photo);
      written.set(photo.id, mtimeMs);
    }
  }
  return { config, aliases, ledger: entries, photos, staleYears: [...stale].sort((a, b) => a - b) };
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
