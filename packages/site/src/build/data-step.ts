// The data step of the site build (AC-8.5). Node only: never import it from browser code.
// Only an allowlist of data/ reaches the build: index.json, photos-YYYY.json and
// photos-unknown.json without hidden records, and config.json. ledger.jsonl, .backup, .sync-state.json, .cache and aliases.json never do.
// common-tags.json is neither read nor copied: the site shows no common tags (AC-8.44).
import { existsSync } from "node:fs";
import { mkdir, readdir } from "node:fs/promises";
import { join } from "node:path";
import {
  STATS_FILE,
  buildIndex,
  configDocument,
  configSchema,
  indexDocument,
  photosDocumentFor,
  photosFileName,
  photoYearKey,
  statsDocument,
  yearFromPhotosFileName,
  type Config,
  type GalleryIndex,
  type Photo,
  type YearKey,
} from "@gallery/shared";
import { readJsonFile, serializeDocument, writeFileAtomic } from "@gallery/shared/node";
import type { SiteConfig } from "../data/source.ts";
import { readStats } from "./stats.ts";

export interface SiteData {
  index: GalleryIndex;
  config: Config;
  /** Output file name -> exact file text. */
  files: Map<string, string>;
}

export class DataStepError extends Error {
  override name = "DataStepError";
}

/**
 * Validates data/ and returns the files to publish, with stats.json when `statsDir` holds an export of
 * the view counts (FR-17). Throws when anything is invalid or index.json is stale.
 */
export async function prepareSiteData(dataDir: string, statsDir?: string): Promise<SiteData> {
  if (!existsSync(join(dataDir, "index.json"))) throw new DataStepError(`no index.json in ${dataDir}`);
  const configPath = join(dataDir, "config.json");
  const config = existsSync(configPath) ? await readJsonFile(configPath, configDocument) : configSchema.parse({});

  const all: Photo[] = [];
  // Year files and photos-unknown.json (undated photos, W4.91), copied the same way.
  const years: YearKey[] = [];
  for (const name of (await readdir(dataDir)).sort()) {
    const year = yearFromPhotosFileName(name);
    if (year === undefined) continue;
    // readJsonFile with photosDocumentFor(year) parses with photosFileSchemaFor(year).
    all.push(...(await readJsonFile(join(dataDir, name), photosDocumentFor(year))));
    years.push(year);
  }
  const visible = all.filter((p) => !p.hidden);

  const index = await readJsonFile(join(dataDir, "index.json"), indexDocument);
  const expected = serializeDocument(buildIndex(visible, config), indexDocument, "buildIndex()");
  const actual = serializeDocument(index, indexDocument, "index.json");
  if (expected !== actual) {
    throw new DataStepError("data/index.json differs from buildIndex() of the public photos; save in the admin tool or rerun upload to rebuild it");
  }

  const files = new Map<string, string>();
  files.set("index.json", actual);
  files.set("config.json", serializeDocument(config, configDocument, "config.json"));
  for (const year of years) {
    const records = visible.filter((p) => photoYearKey(p) === year);
    if (records.length > 0) files.set(photosFileName(year), serializeDocument(records, photosDocumentFor(year), photosFileName(year)));
  }
  const stats = await readStats(statsDir, visible);
  if (stats) files.set(STATS_FILE, serializeDocument(stats, statsDocument, STATS_FILE));
  return { index, config, files };
}

/** Writes the prepared files into `<outDir>`, each atomically. */
export async function writeSiteData(data: SiteData, outDir: string): Promise<void> {
  await mkdir(outDir, { recursive: true });
  for (const [name, text] of data.files) await writeFileAtomic(join(outDir, name), text);
}

/**
 * The config fields the bundle needs (merged at build time, so a photo page fetches no config.json
 * and the site fetches no common-tags.json; AC-8.44).
 */
export function siteConfigOf(config: Config): SiteConfig {
  const out: SiteConfig = {};
  if (config.creatorName) out.creatorName = config.creatorName;
  if (config.creatorUrl) out.creatorUrl = config.creatorUrl;
  return out;
}
