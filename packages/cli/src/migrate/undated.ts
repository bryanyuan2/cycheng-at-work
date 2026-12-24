// One-off migration (W4.91, AC-5.7): moves every record whose dateSource is "file" out of the
// year files into data/photos-unknown.json without its year, then rewrites index.json.
// Local files only: no S3 or network call. Running it again changes no byte.

import { existsSync } from "node:fs";
import { readdir, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import {
  buildIndex,
  stableStringify,
  configDocument,
  configSchema,
  groupPhotosByYear,
  indexDocument,
  parseWith,
  photoSchema,
  photosDocumentFor,
  photosFileName,
  UNKNOWN_YEAR,
  yearFromPhotosFileName,
} from "@gallery/shared";
import type { Photo, YearKey } from "@gallery/shared";
import { readJsonFile, writeJsonFile } from "@gallery/shared/node";
import { CONFIG_FILE, INDEX_FILE } from "../upload/data.ts";

export interface MigrateUndatedResult {
  /** Ids moved to photos-unknown.json by this run, sorted. */
  moved: string[];
  /** Photo files written (created or changed), sorted. */
  written: string[];
  /** Year files deleted because they were left empty, sorted. */
  deleted: string[];
}

/**
 * Reads a photo file without the year rules of the current schema: a year file written before
 * W4.91 may still hold file-dated records with a year. Each record is checked with photoSchema
 * after its year is dropped.
 */
async function readLegacy(path: string): Promise<{ photos: Photo[]; moved: string[] }> {
  const raw: unknown = JSON.parse(await readFile(path, "utf8"));
  if (!Array.isArray(raw)) throw new Error(`${path}: must be a JSON array of photo records`);
  const moved: string[] = [];
  const photos = raw.map((value: unknown, i) => {
    const record = { ...(value as Record<string, unknown>) };
    if (record.dateSource === "file" && "year" in record) {
      delete record.year;
      if (typeof record.id === "string") moved.push(record.id);
    }
    return parseWith(photoSchema, record, `${path}[${String(i)}]`);
  });
  return { photos, moved };
}

export interface MigrateUndatedDeps {
  /** Writes one photo file; injectable so tests can interrupt the run. Defaults to writeJsonFile. */
  writePhotos?: (path: string, photos: Photo[], year: YearKey) => Promise<{ written: boolean }>;
}

const defaultWritePhotos = (path: string, photos: Photo[], year: YearKey) => writeJsonFile(path, photos, photosDocumentFor(year));

/**
 * Moves undated records into photos-unknown.json. photos-unknown.json is written before any year
 * file is rewritten, so an interrupted run leaves a record in two files, never in none. A rerun
 * keeps one copy when both are the same record once the year is dropped, and refuses any other
 * duplicate.
 */
export async function migrateUndated(dataDir: string, deps: MigrateUndatedDeps = {}): Promise<MigrateUndatedResult> {
  const writePhotos = deps.writePhotos ?? defaultWritePhotos;
  const files = new Map<string, YearKey>();
  for (const name of (await readdir(dataDir)).sort()) {
    const year = yearFromPhotosFileName(name);
    if (year !== undefined) files.set(name, year);
  }
  const all = new Map<string, Photo>();
  const moved: string[] = [];
  for (const name of files.keys()) {
    const path = join(dataDir, name);
    const legacy = await readLegacy(path);
    for (const p of legacy.photos) {
      const previous = all.get(p.id);
      // Left by an interrupted run: the same record in its old year file and in photos-unknown.json.
      if (previous && stableStringify(previous) !== stableStringify(p)) {
        throw new Error(`photo ${p.id} is in more than one photo file with different content; keep one copy and rerun`);
      }
      all.set(p.id, p);
    }
    moved.push(...legacy.moved);
  }

  const groups = groupPhotosByYear([...all.values()]);
  // photos-unknown.json first: the year files lose their undated records only once it holds them.
  const order = [...groups.keys()].sort((a, b) => (a === UNKNOWN_YEAR ? -1 : b === UNKNOWN_YEAR ? 1 : 0));
  const written: string[] = [];
  for (const year of order) {
    const name = photosFileName(year);
    const result = await writePhotos(join(dataDir, name), groups.get(year) ?? [], year);
    if (result.written) written.push(name);
  }
  const deleted: string[] = [];
  for (const [name, year] of files) {
    if (groups.has(year)) continue;
    await rm(join(dataDir, name), { force: true });
    deleted.push(name);
  }

  const configPath = join(dataDir, CONFIG_FILE);
  const config = existsSync(configPath) ? await readJsonFile(configPath, configDocument) : parseWith(configSchema, {}, configPath);
  await writeJsonFile(join(dataDir, INDEX_FILE), buildIndex([...all.values()], config), indexDocument);

  return { moved: [...new Set(moved)].sort(), written: written.sort(), deleted: deleted.sort() };
}
