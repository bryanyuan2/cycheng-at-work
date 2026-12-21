import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { S3Client } from "@aws-sdk/client-s3";
import { UPLOAD_USAGE, parseUploadArgs } from "./upload/args.ts";
import { formatSummary } from "./upload/report.ts";
import { UsageError, runUpload } from "./upload/upload.ts";

export { runUpload, UsageError } from "./upload/upload.ts";
export type { UploadDeps, UploadOptions, UploadResult, UploadSteps } from "./upload/upload.ts";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

async function upload(argv: readonly string[]): Promise<number> {
  // Local secrets (bucket name, credentials) may live in the git-ignored .env at the repo root.
  const envFile = join(repoRoot, ".env");
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  const bucket = process.env.GALLERY_S3_BUCKET;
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

async function main(argv: readonly string[]): Promise<number> {
  const [command, ...rest] = argv;
  try {
    if (command === "upload") return await upload(rest);
    console.error(`unknown command: ${command ?? "(none)"}`);
    return 2;
  } catch (error) {
    if (error instanceof UsageError) {
      console.error(`${error.message}\n\n${UPLOAD_USAGE}`);
      return 2;
    }
    throw error;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
