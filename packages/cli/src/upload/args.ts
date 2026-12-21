import { isAbsolute, resolve } from "node:path";
import { parseArgs } from "node:util";
import type { UploadOptions } from "./upload.ts";
import { UsageError } from "./upload.ts";

export const UPLOAD_USAGE = `Usage: npm run upload -- <folder> [options]

Options:
  --dry-run             only list what would be added and skipped; write nothing
  --retry-failed        also process files whose last run failed
  --force               reprocess files even when already uploaded (same S3 paths)
  --regen-thumbs        only regenerate and upload the resized images
  --refresh-meta        only reread EXIF and update read-only fields
  --ids <id,...>        with --regen-thumbs or --refresh-meta: only these photo ids
  --tags <tag,...>      tags for newly added photos
  --data-dir <dir>      data directory (default: <repo>/data)
  --cache-dir <dir>     cache directory (default: <repo>/.cache)

Environment: GALLERY_S3_BUCKET (bucket name), AWS_REGION and the usual AWS credentials.`;

function splitList(value: string | undefined): string[] | undefined {
  if (value === undefined) return undefined;
  return value
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s !== "");
}

/** Parses `upload` arguments. Relative paths resolve against `cwd`. */
export function parseUploadArgs(
  argv: readonly string[],
  defaults: { cwd: string; dataDir: string; cacheDir: string; bucket?: string },
): UploadOptions {
  let parsed;
  try {
    parsed = parseArgs({
      args: [...argv],
      allowPositionals: true,
      options: {
        "dry-run": { type: "boolean" },
        "retry-failed": { type: "boolean" },
        force: { type: "boolean" },
        "regen-thumbs": { type: "boolean" },
        "refresh-meta": { type: "boolean" },
        ids: { type: "string" },
        tags: { type: "string" },
        "data-dir": { type: "string" },
        "cache-dir": { type: "string" },
      },
    });
  } catch (error) {
    throw new UsageError(error instanceof Error ? error.message : String(error));
  }
  const { values, positionals } = parsed;
  const [folder, ...extra] = positionals;
  if (!folder) throw new UsageError("missing <folder>");
  if (extra.length > 0) throw new UsageError(`unexpected arguments: ${extra.join(" ")}`);
  const abs = (p: string): string => (isAbsolute(p) ? p : resolve(defaults.cwd, p));
  const options: UploadOptions = {
    folder: abs(folder),
    dataDir: abs(values["data-dir"] ?? defaults.dataDir),
    cacheDir: abs(values["cache-dir"] ?? defaults.cacheDir),
  };
  if (defaults.bucket) options.bucket = defaults.bucket;
  if (values["dry-run"]) options.dryRun = true;
  if (values["retry-failed"]) options.retryFailed = true;
  if (values.force) options.force = true;
  if (values["regen-thumbs"]) options.regenThumbs = true;
  if (values["refresh-meta"]) options.refreshMeta = true;
  const ids = splitList(values.ids);
  if (ids) options.ids = ids.map((id) => id.toLowerCase());
  const tags = splitList(values.tags);
  if (tags) options.tags = tags;
  return options;
}
