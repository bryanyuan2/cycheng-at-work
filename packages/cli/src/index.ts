import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { S3Client } from "@aws-sdk/client-s3";
import { UPLOAD_USAGE, parseUploadArgs } from "./upload/args.ts";
import { formatSummary } from "./upload/report.ts";
import { UsageError, runUpload } from "./upload/upload.ts";
import { SYNC_USAGE, parseSyncArgs } from "./sync/args.ts";
import { terminalConfirm } from "./sync/confirm.ts";
import type { SyncScope } from "./sync/plan.ts";
import { formatSyncSummary } from "./sync/report.ts";
import { runSync, syncExitCode } from "./sync/sync.ts";
import { migrateUndated } from "./migrate/undated.ts";

export { runUpload, UsageError } from "./upload/upload.ts";
export type { UploadDeps, UploadOptions, UploadResult, UploadSteps } from "./upload/upload.ts";
export { runSync } from "./sync/sync.ts";
export type { SyncDeps, SyncOptions, SyncResult } from "./sync/sync.ts";
export { migrateUndated } from "./migrate/undated.ts";
export type { MigrateUndatedResult } from "./migrate/undated.ts";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

/** Local secrets (bucket name, credentials) may live in the git-ignored .env at the repo root. */
function bucketFromEnv(): string | undefined {
  const envFile = join(repoRoot, ".env");
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  return process.env.GALLERY_S3_BUCKET;
}

async function upload(argv: readonly string[]): Promise<number> {
  const bucket = bucketFromEnv();
  const options = parseUploadArgs(argv, {
    // npm runs workspace scripts inside the package; INIT_CWD is where the user typed the command.
    cwd: process.env.INIT_CWD ?? process.cwd(),
    dataDir: join(repoRoot, "data"),
    cacheDir: join(repoRoot, ".cache"),
    ...(bucket ? { bucket } : {}),
  });
  if (!options.dryRun && !options.bucket) throw new UsageError("set GALLERY_S3_BUCKET (for example in .env)");
  const s3 = options.dryRun ? undefined : new S3Client({});
  const result = await runUpload(options, { ...(s3 ? { s3 } : {}), log: (line) => console.log(line) });
  console.log(formatSummary(result));
  return result.failed.length > 0 ? 1 : 0;
}

async function sync(argv: readonly string[], scope: SyncScope): Promise<number> {
  const bucket = bucketFromEnv();
  const options = parseSyncArgs(argv, scope, {
    cwd: process.env.INIT_CWD ?? process.cwd(),
    dataDir: join(repoRoot, "data"),
    ...(bucket ? { bucket } : {}),
  });
  if (!options.bucket) throw new UsageError("set GALLERY_S3_BUCKET (for example in .env)");
  // Without a terminal there is nobody to ask: deletes then need --yes (FR-15).
  const confirm = process.stdin.isTTY ? terminalConfirm : undefined;
  const result = await runSync(options, { s3: new S3Client({}), log: (line) => console.log(line), ...(confirm ? { confirm } : {}) });
  console.log(formatSyncSummary(result));
  return syncExitCode(result);
}

/** One-off W4.91 migration: undated photos out of the year files into photos-unknown.json (AC-5.7). */
async function migrate(argv: readonly string[]): Promise<number> {
  if (argv.length > 0) throw new UsageError(`migrate-undated takes no arguments: ${argv.join(" ")}`);
  const result = await migrateUndated(join(repoRoot, "data"));
  console.log(`moved ${String(result.moved.length)} undated photo(s) to photos-unknown.json`);
  for (const file of result.written) console.log(`written: ${file}`);
  for (const file of result.deleted) console.log(`deleted: ${file}`);
  return 0;
}

async function main(argv: readonly string[]): Promise<number> {
  const [command, ...rest] = argv;
  try {
    if (command === "upload") return await upload(rest);
    if (command === "sync") return await sync(rest, "all");
    if (command === "sync-downloads") return await sync(rest, "downloads");
    if (command === "migrate-undated") return await migrate(rest);
    console.error(`unknown command: ${command ?? "(none)"}`);
    return 2;
  } catch (error) {
    if (error instanceof UsageError) {
      const usage = command === "upload" ? UPLOAD_USAGE : command === "migrate-undated" ? "usage: migrate-undated" : SYNC_USAGE;
      console.error(`${error.message}\n\n${usage}`);
      return 2;
    }
    throw error;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
