import { readFileSync } from "node:fs";
import { builtinModules } from "node:module";
import { dirname, join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import * as main from "@gallery/shared";
import * as nodeEntry from "@gallery/shared/node";

const srcDir = join(import.meta.dirname, "..", "src");
const builtins = new Set(builtinModules);

/** Static import graph of src/: every module reachable from `entry`, with its import specifiers. */
function importGraph(entry: string): Map<string, string[]> {
  const graph = new Map<string, string[]>();
  const visit = (file: string) => {
    if (graph.has(file)) return;
    const text = readFileSync(file, "utf8");
    const specs = [...text.matchAll(/^\s*(?:import|export)\s[^;]*?from\s+["']([^"']+)["']|^\s*import\s+["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/gms)].map(
      (m) => (m[1] ?? m[2] ?? m[3]) as string,
    );
    graph.set(file, specs);
    for (const s of specs) if (s.startsWith(".")) visit(resolve(dirname(file), s));
  };
  visit(entry);
  return graph;
}

describe("entry points", () => {
  it("nothing reachable from the browser entry imports a node builtin", () => {
    const graph = importGraph(join(srcDir, "index.ts"));
    expect(graph.size).toBeGreaterThan(5);
    const offenders = [...graph].flatMap(([file, specs]) =>
      specs.filter((s) => s.startsWith("node:") || builtins.has(s.split("/")[0] as string)).map((s) => `${file}: ${s}`),
    );
    expect(offenders).toEqual([]);
  });

  it("the import-graph check does detect node builtins (control)", () => {
    const specs = [...importGraph(join(srcDir, "node.ts")).values()].flat();
    expect(specs.some((s) => s.startsWith("node:"))).toBe(true);
  });

  it("exports the agreed public API from each entry", () => {
    expect(Object.keys(main).sort()).toEqual([
      "COMMON_TAGS_FILE",
      "DATE_SOURCES",
      "DEFAULT_FEATURED_LIMIT",
      "DEFAULT_LICENSE",
      "DERIVATIVE_SIZES",
      "LEDGER_STATUSES",
      "LEDGER_VERSION",
      "LICENSES",
      "PHOTO_SOURCES",
      "STATS_FILE",
      "SYNC_STATE_VERSION",
      "SchemaValidationError",
      "UNKNOWN_YEAR",
      "VIEW_COUNTS_FILE",
      "addDays",
      "aliasesDocument",
      "aliasesSchema",
      "buildIndex",
      "commonTagsDocument",
      "commonTagsSchema",
      "comparePhotos",
      "compareTakenAt",
      "compareYearKeys",
      "configDocument",
      "configSchema",
      "dailyViewsDocument",
      "dailyViewsFileName",
      "dailyViewsSchema",
      "daySchema",
      "derivativeKey",
      "deriveMonth",
      "deriveYear",
      "dimensionsSchema",
      "downloadKey",
      "effectiveFeaturedTags",
      "extSchema",
      "extensionOf",
      "galleryIndexSchema",
      "geoSchema",
      "groupPhotosByYear",
      "indexDocument",
      "isDailyViewsFileName",
      "isIsoInstant",
      "isMd5",
      "isNormalizedTag",
      "isTakenAt",
      "isoInstantSchema",
      "ledgerEntrySchema",
      "licenseSchema",
      "md5Schema",
      "normalizeTag",
      "normalizeTags",
      "originalKey",
      "originalKeySchema",
      "parseWith",
      "photoSchema",
      "photoYearKey",
      "photosDocumentFor",
      "photosFileName",
      "photosFileSchema",
      "photosFileSchemaFor",
      "relativePathSchema",
      "resolveTag",
      "sortPhotos",
      "stableStringify",
      "statsDocument",
      "statsSchema",
      "syncPhotoStateSchema",
      "syncStateDocument",
      "syncStateSchema",
      "tagSchema",
      "takenAtSchema",
      "viewCountsDocument",
      "viewCountsSchema",
      "withDerivedYear",
      "yearFor",
      "yearFromPhotosFileName",
    ]);
    expect(Object.keys(nodeEntry).sort()).toEqual([
      "appendLedgerEntries",
      "backupFile",
      "defaultBackupDir",
      "latestByMd5",
      "md5Bytes",
      "md5File",
      "parseDocument",
      "parseLedger",
      "readJsonFile",
      "readLedgerFile",
      "serializeDocument",
      "writeFileAtomic",
      "writeJsonFile",
    ]);
    for (const internal of [
      "parseDateTime",
      "localTimeKey",
      "stableStringifyLine",
      "serializeLedgerEntry",
      "canonicalizePhoto",
      "canonicalizePhotos",
      "canonicalizeAliases",
      "buildAliasLookup",
      "compareStrings",
      "MD5_RE",
      "ORIGINAL_KEY_RE",
      "photosDocument",
      "md5Bytes",
      "readJsonFile",
    ]) {
      expect(main).not.toHaveProperty(internal);
    }
    expect(nodeEntry).not.toHaveProperty("photosDocument");
  });
});
