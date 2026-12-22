import { isAbsolute, resolve } from "node:path";
import { parseArgs } from "node:util";
import type { SyncScope } from "./plan.ts";
import type { SyncOptions } from "./sync.ts";
import { UsageError } from "./sync.ts";

export const SYNC_USAGE = `Usage: npm run sync -- [options]
       npm run sync-downloads -- [options]

sync applies photo states to S3: download copies and the S3 objects of deleted photos.
sync-downloads only adds and removes download copies.

Options:
  --dry-run             only list what would be added and removed; change nothing
  --yes                 delete without asking (needed when there is no terminal)
  --data-dir <dir>      data directory (default: <repo>/data)

Environment: GALLERY_S3_BUCKET (bucket name), AWS_REGION and the usual AWS credentials.`;

/** Parses `sync` / `sync-downloads` arguments. Relative paths resolve against `cwd`. */
export function parseSyncArgs(argv: readonly string[], scope: SyncScope, defaults: { cwd: string; dataDir: string; bucket?: string }): SyncOptions {
  let parsed;
  try {
    parsed = parseArgs({
      args: [...argv],
      allowPositionals: false,
      options: {
        "dry-run": { type: "boolean" },
        yes: { type: "boolean" },
        "data-dir": { type: "string" },
      },
    });
  } catch (error) {
    throw new UsageError(error instanceof Error ? error.message : String(error));
  }
  const { values } = parsed;
  const dir = values["data-dir"] ?? defaults.dataDir;
  const options: SyncOptions = { dataDir: isAbsolute(dir) ? dir : resolve(defaults.cwd, dir), scope };
  if (defaults.bucket) options.bucket = defaults.bucket;
  if (values["dry-run"]) options.dryRun = true;
  if (values.yes) options.yes = true;
  return options;
}
