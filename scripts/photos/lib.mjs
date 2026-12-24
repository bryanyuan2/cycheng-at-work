// Shared helpers for the photo batch scripts (scripts/photos/*.mjs), used for every upload and for W5.
// They read the git-ignored .env for the bucket, profile and CDN, and redact local paths and AWS
// identifiers from everything they print, so their output can go into PRs and public records as is.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
export const dataDir = join(repoRoot, "data");
export const logDir = join(repoRoot, ".cache", "upload-logs");

const envFile = join(repoRoot, ".env");
if (existsSync(envFile)) process.loadEnvFile(envFile);

export const env = {
  bucket: process.env.GALLERY_S3_BUCKET ?? "",
  region: process.env.AWS_REGION ?? "",
  profile: process.env.AWS_PROFILE ?? "",
  cdn: (process.env.VITE_CDN_BASE_URL ?? "").replace(/\/$/, ""),
};

export const s3Url = () => `https://${env.bucket}.s3.${env.region}.amazonaws.com`;

/** Parses `--name value` and `--flag` options; the rest are positional. */
export function parseArgs(argv, valueOptions = []) {
  const opts = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) opts._.push(a);
    else if (valueOptions.includes(a.slice(2))) opts[a.slice(2)] = argv[++i];
    else opts[a.slice(2)] = true;
  }
  return opts;
}

export function die(message) {
  console.error(message);
  process.exit(2);
}

let sourceDir = "";
/** Registers the photo source folder so redact() prints it as <source>. */
export function setSource(dir) {
  sourceDir = resolve(dir);
  if (!existsSync(sourceDir)) die(`no such folder: ${dir}`);
  return sourceDir;
}

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Redacts the source folder, home paths, bucket, CDN domain and account ids. */
export function redact(text) {
  let out = String(text);
  if (sourceDir) out = out.replace(new RegExp(escape(sourceDir), "g"), "<source>");
  out = out.replace(new RegExp(escape(homedir()), "g"), "~");
  if (env.cdn) out = out.replace(new RegExp(escape(new URL(env.cdn).host), "g"), "<distribution-domain>");
  if (env.bucket) out = out.replace(new RegExp(escape(env.bucket), "g"), "<bucket>");
  // Account ids only inside ARNs: 12-digit runs also occur in photo file names.
  return out.replace(/(arn:aws:[a-z0-9-]*:[a-z0-9-]*:)\d{12}/g, "$1<account-id>");
}

export const say = (line = "") => console.log(redact(line));

/** Every photo record in data/photos-YYYY.json and data/photos-unknown.json (undated photos, W4.91). */
export function readPhotos(dir = dataDir) {
  const photos = [];
  for (const f of readdirSync(dir).filter((f) => /^photos-(\d{4}|unknown)\.json$/.test(f)).sort()) {
    photos.push(...JSON.parse(readFileSync(join(dir, f), "utf8")));
  }
  return photos;
}

/** A record's year, or "unknown" for an undated photo, which has no year since W4.91. */
export function yearKeyOf(photo) {
  return photo.year ?? "unknown";
}

/** The latest ledger entry per MD5 (the ledger is append-only; the last line wins). */
export function readLedger() {
  const latest = new Map();
  const file = join(dataDir, "ledger.jsonl");
  if (!existsSync(file)) return latest;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    if (!line) continue;
    const e = JSON.parse(line);
    latest.set(e.md5, e);
  }
  return latest;
}

export function countBy(items, key) {
  const out = {};
  for (const item of items) out[key(item)] = (out[key(item)] ?? 0) + 1;
  return out;
}

/** Runs a command, returning stdout; dies with its stderr on failure. */
export function run(cmd, args, { allowFail = false } = {}) {
  const r = spawnSync(cmd, args, { encoding: "utf8", maxBuffer: 1 << 30 });
  if (r.status !== 0 && !allowFail) die(redact(`${cmd} failed: ${(r.stderr || r.stdout || "").trim().split("\n").slice(-3).join("\n")}`));
  return r.stdout;
}

/** Number of objects under an S3 prefix, with the CLI profile from .env. */
export function s3Count(prefix) {
  if (!env.bucket) die("GALLERY_S3_BUCKET is not set (.env)");
  // The CLI paginates and applies --query per page, so count the keys instead.
  return s3Keys(prefix).length;
}

/** Keys under an S3 prefix. */
export function s3Keys(prefix) {
  const out = run("aws", ["s3api", "list-objects-v2", "--bucket", env.bucket, "--prefix", prefix, "--query", "Contents[].Key", "--output", "json"]);
  return JSON.parse(out) ?? [];
}

/** HTTP status and selected headers of an anonymous GET. */
export async function probe(url, headers = []) {
  const res = await fetch(url, { redirect: "manual" });
  await res.arrayBuffer();
  return { status: res.status, headers: Object.fromEntries(headers.map((h) => [h, res.headers.get(h)])) };
}

export const pass = (ok) => (ok ? "PASS" : "FAIL");
