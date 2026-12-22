// Data validation run before the site build (FR-9): parses data/ with the shared schemas.
// Exits non-zero on the first invalid file, so a failed validation stops the deploy.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { COMMON_TAGS_FILE, commonTagsSchema, configSchema, galleryIndexSchema, parseWith, photosFileSchemaFor, yearFromPhotosFileName } from "@gallery/shared";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = resolve(process.argv[2] ?? process.env.SITE_DATA_DIR ?? join(root, "data"));

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

/** Validates every file of dataDir; returns the number of files checked. Throws on the first problem. */
export function validateData(dir) {
  let checked = 0;
  const indexPath = join(dir, "index.json");
  if (!existsSync(indexPath)) throw new Error(`no index.json in ${dir}`);
  parseWith(galleryIndexSchema, readJson(indexPath), indexPath);
  checked++;
  const configPath = join(dir, "config.json");
  if (existsSync(configPath)) {
    parseWith(configSchema, readJson(configPath), configPath);
    checked++;
  }
  // The owner's common tags are optional: a missing file means an empty list.
  const commonTagsPath = join(dir, COMMON_TAGS_FILE);
  if (existsSync(commonTagsPath)) {
    parseWith(commonTagsSchema, readJson(commonTagsPath), commonTagsPath);
    checked++;
  }
  for (const name of readdirSync(dir).sort()) {
    const year = yearFromPhotosFileName(name);
    if (year === undefined) continue;
    parseWith(photosFileSchemaFor(year), readJson(join(dir, name)), join(dir, name));
    checked++;
  }
  return checked;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    console.log(`data validation passed (${validateData(dataDir)} files)`);
  } catch (error) {
    console.error(`data validation failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
