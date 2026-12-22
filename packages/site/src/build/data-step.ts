// The data step of the site build (AC-8.5). Node only: never import it from browser code.
// Only an allowlist of data/ reaches the build: index.json, photos-YYYY.json without hidden
// records, and config.json. ledger.jsonl, .backup, .sync-state.json, .cache and aliases.json never do.
// common-tags.json is read and merged into the bundle (virtual:site-config), never copied.
import { existsSync } from "node:fs";
import { mkdir, readdir } from "node:fs/promises";
import { join } from "node:path";
import {
  COMMON_TAGS_FILE,
  buildIndex,
  commonTagsDocument,
  configDocument,
  configSchema,
  indexDocument,
  photosDocumentFor,
  photosFileName,
  yearFromPhotosFileName,
  type CommonTags,
  type Config,
  type GalleryIndex,
  type Photo,
} from "@gallery/shared";
import { readJsonFile, serializeDocument, writeFileAtomic } from "@gallery/shared/node";
import type { SiteConfig } from "../data/source.ts";

export interface SiteData {
  index: GalleryIndex;
  config: Config;
  /** The owner's common tags; empty when data/common-tags.json is missing. Bundled, not copied. */
  commonTags: CommonTags;
  /** Output file name -> exact file text. */
  files: Map<string, string>;
}

export class DataStepError extends Error {
  override name = "DataStepError";
}

/** Validates data/ and returns the files to publish. Throws when anything is invalid or index.json is stale. */
export async function prepareSiteData(dataDir: string): Promise<SiteData> {
  if (!existsSync(join(dataDir, "index.json"))) throw new DataStepError(`no index.json in ${dataDir}`);
  const configPath = join(dataDir, "config.json");
  const config = existsSync(configPath) ? await readJsonFile(configPath, configDocument) : configSchema.parse({});
  const commonTagsPath = join(dataDir, COMMON_TAGS_FILE);
  const commonTags = existsSync(commonTagsPath) ? await readJsonFile(commonTagsPath, commonTagsDocument) : [];

  const all: Photo[] = [];
  const years: number[] = [];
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
    const records = visible.filter((p) => p.year === year);
    if (records.length > 0) files.set(photosFileName(year), serializeDocument(records, photosDocumentFor(year), photosFileName(year)));
  }
  return { index, config, commonTags, files };
}

/** Writes the prepared files into `<outDir>`, each atomically. */
export async function writeSiteData(data: SiteData, outDir: string): Promise<void> {
  await mkdir(outDir, { recursive: true });
  for (const [name, text] of data.files) await writeFileAtomic(join(outDir, name), text);
}

/**
 * The config fields the bundle needs (merged at build time, so a photo page fetches no config.json
 * and the "Filter" panel fetches no common-tags.json).
 */
export function siteConfigOf(config: Config, commonTags: readonly string[] = []): SiteConfig {
  const out: SiteConfig = {};
  if (config.creatorName) out.creatorName = config.creatorName;
  if (config.creatorUrl) out.creatorUrl = config.creatorUrl;
  if (commonTags.length > 0) out.commonTags = [...commonTags];
  return out;
}
