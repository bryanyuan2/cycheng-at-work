// Synthetic data for admin tests. No real photos; ids are MD5s of counters.

import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  aliasesDocument,
  buildIndex,
  configDocument,
  deriveYear,
  groupPhotosByYear,
  indexDocument,
  originalKey,
  photosDocumentFor,
  photosFileName,
  stableStringify,
  yearFromPhotosFileName,
} from "@gallery/shared";
import type { Aliases, ConfigInput, LedgerEntry, Photo } from "@gallery/shared";
import { appendLedgerEntries, md5Bytes, writeJsonFile } from "@gallery/shared/node";

export function makePhoto(overrides: Partial<Photo> = {}): Photo {
  const id = overrides.id ?? md5Bytes("photo-0");
  const takenAt = overrides.takenAt ?? "2024-05-01T10:20:30+08:00";
  const dateSource = overrides.dateSource ?? "exif";
  return {
    id,
    takenAt,
    // An undated photo (dateSource "file") has no year (W4.91).
    ...(dateSource === "file" ? {} : { year: deriveYear(takenAt) }),
    dateSource,
    width: 6000,
    height: 4000,
    exif: { camera: "Fujifilm X-T5", lens: "XF16-55mmF2.8 R LM WR" },
    original: { name: "DSCF0001.JPG", ext: "jpg", mime: "image/jpeg", bytes: 12_345_678, key: originalKey(id, "jpg", takenAt) },
    source: "direct",
    sizes: {
      thumb: { width: 480, height: 320 },
      medium: { width: 1200, height: 800 },
      large: { width: 2048, height: 1365 },
    },
    title: "",
    description: "",
    tags: [],
    hidden: false,
    uploadedAt: "2026-01-02T03:04:05.000Z",
    downloadable: false,
    license: "by-nc-sa",
    ...overrides,
  };
}

/** Deterministic PRNG (mulberry32). */
export function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TAGS = ["台北", "東京", "family", "cat", "dog", "street", "sunset", "sea", "food", "night", "travel", "vacation"];

/** `count` photos over 2022-2024 with seeded tags, titles, geo, a few hidden ones and one RAW companion. */
export function samplePhotos(count = 120, seed = 7): Photo[] {
  const rand = prng(seed);
  const pad = (n: number) => String(n).padStart(2, "0");
  const photos: Photo[] = [];
  for (let i = 0; i < count; i++) {
    const id = md5Bytes(`admin-sample-${seed}-${i}`);
    const year = 2022 + (i % 3);
    const takenAt = `${year}-${pad(1 + Math.floor(rand() * 12))}-${pad(1 + Math.floor(rand() * 28))}T${pad(Math.floor(rand() * 24))}:${pad(Math.floor(rand() * 60))}:00+08:00`;
    const tags = [...new Set(Array.from({ length: Math.floor(rand() * 4) }, () => TAGS[Math.floor(rand() * TAGS.length)] as string))].sort();
    const p = makePhoto({
      id,
      takenAt,
      title: rand() < 0.4 ? `title ${i}` : "",
      tags,
      hidden: i % 17 === 5,
      original: { name: `DSCF${String(i).padStart(4, "0")}.JPG`, ext: "jpg", mime: "image/jpeg", bytes: 1_000_000 + i, key: originalKey(id, "jpg", takenAt) },
    });
    if (rand() < 0.5) p.geo = { lat: Math.round((22 + rand() * 3) * 1000) / 1000, lng: Math.round((120 + rand() * 2) * 1000) / 1000 };
    if (i === 4) p.companion = { md5: md5Bytes(`admin-sample-raw-${i}`), name: "DSCF0004.RAF", ext: "raf", bytes: 50_000_000, key: originalKey(id, "raf", takenAt) };
    photos.push(p);
  }
  return photos;
}

export const SAMPLE_ALIASES: Aliases = { travel: ["trip"] };
export const SAMPLE_CONFIG: ConfigInput = { creatorName: "Test Owner" };

/** Writes a canonical data/ directory (year files, aliases, config, index and a ledger with one `done` line per photo). */
export async function writeDataDir(dir: string, photos: Photo[], aliases: Aliases = SAMPLE_ALIASES, config: ConfigInput = SAMPLE_CONFIG): Promise<void> {
  mkdirSync(dir, { recursive: true });
  for (const [year, list] of groupPhotosByYear(photos)) {
    await writeJsonFile(join(dir, photosFileName(year)), list, photosDocumentFor(year));
  }
  await writeJsonFile(join(dir, "aliases.json"), aliases, aliasesDocument);
  await writeJsonFile(join(dir, "config.json"), config, configDocument);
  await writeJsonFile(join(dir, "index.json"), buildIndex(photos, config), indexDocument);
  const ledger: LedgerEntry[] = photos.map((p) => ({
    md5: p.id,
    file: p.original.name,
    bytes: p.original.bytes,
    key: p.original.key,
    status: "done",
    at: "2026-01-01T00:00:00.000Z",
    v: 1,
  }));
  await appendLedgerEntries(join(dir, "ledger.jsonl"), ledger);
}

/** Text of every top-level data file (not backups), by name. */
export function snapshot(dir: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const name of readdirSync(dir).sort()) {
    if (name.endsWith(".json") || name.endsWith(".jsonl")) out.set(name, readFileSync(join(dir, name), "utf8"));
  }
  return out;
}

/** Every photo record in a snapshot, by id. */
export function recordsOf(files: Map<string, string>): Map<string, Photo> {
  const out = new Map<string, Photo>();
  for (const [name, text] of files) {
    if (yearFromPhotosFileName(name) === undefined) continue;
    for (const p of JSON.parse(text) as Photo[]) out.set(p.id, p);
  }
  return out;
}

/** The exact bytes a record occupies inside a canonical photos-YYYY.json. */
export function recordBlock(p: Photo): string {
  return stableStringify([p]).split("\n").slice(1, -2).join("\n");
}

/** Ids whose parsed record differs between two snapshots (including added or removed ids). */
export function changedIds(before: Map<string, string>, after: Map<string, string>): string[] {
  const a = recordsOf(before);
  const b = recordsOf(after);
  const ids = new Set([...a.keys(), ...b.keys()]);
  return [...ids].filter((id) => {
    const x = a.get(id);
    const y = b.get(id);
    return x === undefined || y === undefined || stableStringify(x) !== stableStringify(y);
  }).sort();
}

/** Recursively freezes a value so tests catch any mutation by an edit. */
export function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value)) deepFreeze(v);
  }
  return value;
}
