// Synthetic sample data for the local preview (`npm run demo`, `npm run demo:admin`; FR-8).
// Everything is written under the git-ignored .cache/demo/; the repo's data/ is never touched.
// Runs under plain `node` (type stripping only).
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  aliasesDocument,
  buildIndex,
  configDocument,
  deriveYear,
  groupPhotosByYear,
  indexDocument,
  normalizeTags,
  originalKey,
  photosDocumentFor,
  photosFileName,
  type LedgerEntry,
  type Photo,
} from "@gallery/shared";
import { appendLedgerEntries, md5Bytes, writeJsonFile } from "@gallery/shared/node";

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
/** Root of everything the local preview writes. */
export const DEMO_ROOT = join(REPO_ROOT, ".cache", "demo");
// Each demo has its own directories, so `npm run demo` and `npm run demo:admin` can run at the same
// time: neither rewrites the data the other is serving, and admin saves never reach the site's data.
export const DEMO_SITE_DATA_DIR = join(DEMO_ROOT, "site", "data");
export const DEMO_ADMIN_DATA_DIR = join(DEMO_ROOT, "admin", "data");
export const DEMO_ADMIN_CACHE_DIR = join(DEMO_ROOT, "admin", "cache");
/** The demo admin UI build; a `dist` directory, so lint and other tools skip it like any build output. */
export const DEMO_ADMIN_DIST = join(DEMO_ROOT, "admin", "dist");
/** The env variable that turns on placeholder images; honoured only in development builds. */
export const PLACEHOLDER_ENV = "VITE_PLACEHOLDER_IMAGES";

function inside(parent: string, child: string): boolean {
  const rel = relative(parent, child);
  return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
}

/** Refuses any directory inside the repo's data/ or outside .cache/demo/. */
export function assertDemoDir(dir: string): string {
  const abs = resolve(dir);
  if (inside(join(REPO_ROOT, "data"), abs)) throw new Error(`refusing to write demo data inside data/: ${abs}`);
  if (inside(REPO_ROOT, abs) && !inside(DEMO_ROOT, abs)) throw new Error(`demo data belongs under .cache/demo/: ${abs}`);
  return abs;
}

/** Deterministic PRNG (mulberry32), so the sample set is the same on every run. */
function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CAMERAS = ["Fujifilm X-T5", "Sony ILCE-7M4", "Apple iPhone 15 Pro"];
const LENSES = ["XF16-55mmF2.8 R LM WR", "XF35mmF1.4 R", "FE 24-70mm F2.8 GM II"];
const TAGS = ["台北", "東京", "family", "cat", "street", "sunset", "mountain", "sea", "food", "night", "travel", "festival"];
const TITLES = ["Morning walk", "河濱夕陽", "Harbour lights", "老街", "Snow day", "山中小屋"];
const SHUTTERS = [1 / 1000, 1 / 250, 1 / 60, 1 / 8, 0.5, 2, 30];
/** EXIF positions (3 decimals) given to every third photo, so the site's map has something to show. */
const PLACES = [
  { lat: 25.033, lng: 121.565 },
  { lat: 35.659, lng: 139.7 },
  { lat: 24.147, lng: 120.674 },
  { lat: 22.627, lng: 120.301 },
];

/** `count` public and a few hidden photos over several years, with every EXIF field in use. */
export function demoPhotos(count = 240, seed = 42): Photo[] {
  const rand = prng(seed);
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length)] as T;
  const pad = (n: number) => String(n).padStart(2, "0");
  const out: Photo[] = [];
  for (let i = 0; i < count; i++) {
    const id = md5Bytes(`demo-photo-${seed}-${i}`);
    const year = 2019 + Math.floor(rand() * 7);
    const takenAt = `${year}-${pad(1 + Math.floor(rand() * 12))}-${pad(1 + Math.floor(rand() * 28))}T${pad(Math.floor(rand() * 24))}:${pad(Math.floor(rand() * 60))}:00+08:00`;
    const portrait = rand() < 0.3;
    const scale = (s: number) => (portrait ? { width: Math.round((s * 2) / 3), height: s } : { width: s, height: Math.round((s * 2) / 3) });
    const focalLength = pick([16, 23, 35, 56, 24.5, 70]);
    const exif: Photo["exif"] =
      rand() < 0.85
        ? {
            camera: pick(CAMERAS),
            lens: pick(LENSES),
            focalLength,
            focalLength35: Math.round(focalLength * 1.5),
            fNumber: pick([1.4, 2, 2.8, 4, 8]),
            exposureTime: pick(SHUTTERS),
            iso: pick([100, 200, 400, 1600, 6400]),
            exposureBias: pick([0, 0.33, 0.67, -0.67, -1.33]),
          }
        : {};
    out.push({
      id,
      takenAt,
      year: deriveYear(takenAt),
      dateSource: "exif",
      width: portrait ? 4000 : 6000,
      height: portrait ? 6000 : 4000,
      exif,
      // Taken from the index, not the PRNG, so every other field stays as it was before geo was added.
      ...(i % 3 === 0 ? { geo: PLACES[(i / 3) % PLACES.length] as Photo["geo"] } : {}),
      original: { name: `DEMO${String(i).padStart(4, "0")}.JPG`, ext: "jpg", mime: "image/jpeg", bytes: 1_000_000 + i, key: originalKey(id, "jpg", takenAt) },
      source: "direct",
      sizes: { thumb: scale(480), medium: scale(1200), large: scale(2048) },
      title: rand() < 0.5 ? pick(TITLES) : "",
      description: "",
      tags: normalizeTags(Array.from({ length: Math.floor(rand() * 4) }, () => pick(TAGS))),
      hidden: i % 50 === 49,
      uploadedAt: `2026-0${1 + Math.floor(rand() * 9)}-1${Math.floor(rand() * 9)}T12:00:00.000Z`,
      downloadable: false,
      license: "by-nc-sa",
    });
  }
  return out;
}

/**
 * Writes a complete data directory (photos-YYYY.json, index.json, config.json, aliases.json and
 * ledger.jsonl) to `dir`, which must be under .cache/demo/ (or outside the repo, for tests).
 */
export async function writeDemoData(dir: string, photos: readonly Photo[] = demoPhotos()): Promise<string> {
  const abs = assertDemoDir(dir);
  rmSync(abs, { recursive: true, force: true });
  mkdirSync(abs, { recursive: true });
  const config = { creatorName: "Demo", featuredLimit: 8 };
  await writeJsonFile(join(abs, "config.json"), config, configDocument);
  await writeJsonFile(join(abs, "aliases.json"), { travel: ["trip"] }, aliasesDocument);
  for (const [year, list] of groupPhotosByYear(photos)) await writeJsonFile(join(abs, photosFileName(year)), list, photosDocumentFor(year));
  await writeJsonFile(join(abs, "index.json"), buildIndex(photos, config), indexDocument);
  const ledger: LedgerEntry[] = photos.map((p) => ({
    md5: p.id,
    file: p.original.name,
    bytes: p.original.bytes,
    key: p.original.key,
    status: "done",
    at: "2026-01-01T00:00:00.000Z",
    v: 1,
  }));
  await appendLedgerEntries(join(abs, "ledger.jsonl"), ledger);
  return abs;
}

/**
 * Keeps an existing data directory (for example one the admin demo has saved edits to) and
 * writes fresh sample data only when `dir` has no index.json yet, or when `reset` is set.
 */
export async function ensureDemoData(dir: string, { reset = false }: { reset?: boolean } = {}): Promise<string> {
  const abs = assertDemoDir(dir);
  if (!reset && existsSync(join(abs, "index.json"))) return abs;
  return writeDemoData(abs);
}
