// Synthetic data for site tests and the e2e data generator. No real photos; ids are MD5s of counters.
// Must stay runnable by plain `node` (type stripping only): e2e/site/make-data.ts imports it.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import {
  buildIndex,
  configDocument,
  deriveYear,
  groupPhotosByYear,
  indexDocument,
  normalizeTags,
  originalKey,
  photosDocumentFor,
  photosFileName,
  type ConfigInput,
  type GalleryIndex,
  type Photo,
} from "@gallery/shared";
import { md5Bytes, writeJsonFile } from "@gallery/shared/node";

export function photoId(n: number | string): string {
  return md5Bytes(`site-photo-${n}`);
}

export function makePhoto(overrides: Partial<Photo> = {}): Photo {
  const id = overrides.id ?? photoId(0);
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

/** Deterministic PRNG (mulberry32) so generated data is identical on every run. */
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

const CAMERAS = ["Fujifilm X-T5", "Fujifilm X100V", "Sony ILCE-7M4", "Apple iPhone 15 Pro"];
const LENSES = ["XF16-55mmF2.8 R LM WR", "XF35mmF1.4 R", "FE 24-70mm F2.8 GM II"];
export const SYNTHETIC_TAGS = ["台北", "東京", "family", "cat", "street", "sunset", "mountain", "sea", "food", "night", "travel", "festival"];

/** `count` public photos spread over `years` (newest year first in index order), seeded. */
export function syntheticPhotos(count: number, seed = 1, years: readonly number[] = [2019, 2020, 2021, 2022, 2023, 2024]): Photo[] {
  const rand = prng(seed);
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length)] as T;
  const pad = (n: number) => String(n).padStart(2, "0");
  const out: Photo[] = [];
  for (let i = 0; i < count; i++) {
    const id = md5Bytes(`site-synthetic-${seed}-${i}`);
    const year = pick(years);
    const takenAt = `${year}-${pad(1 + Math.floor(rand() * 12))}-${pad(1 + Math.floor(rand() * 28))}T${pad(Math.floor(rand() * 24))}:${pad(Math.floor(rand() * 60))}:00+08:00`;
    const portrait = rand() < 0.3;
    const scale = (s: number) => (portrait ? { width: Math.round((s * 2) / 3), height: s } : { width: s, height: Math.round((s * 2) / 3) });
    const tagCount = Math.floor(rand() * 4);
    out.push(
      makePhoto({
        id,
        takenAt,
        width: portrait ? 4000 : 6000,
        height: portrait ? 6000 : 4000,
        exif: rand() < 0.9 ? { camera: pick(CAMERAS), lens: pick(LENSES) } : {},
        sizes: { thumb: scale(480), medium: scale(1200), large: scale(2048) },
        title: rand() < 0.4 ? `Photo ${i}` : "",
        tags: normalizeTags(Array.from({ length: tagCount }, () => pick(SYNTHETIC_TAGS))),
        uploadedAt: `2026-0${1 + Math.floor(rand() * 9)}-1${Math.floor(rand() * 9)}T12:00:00.000Z`,
        license: rand() < 0.8 ? "by-nc-sa" : rand() < 0.5 ? "by" : "arr",
      }),
    );
  }
  return out;
}

export function indexOf(photos: readonly Photo[], config: ConfigInput = {}): GalleryIndex {
  return buildIndex(photos, config);
}

/** Writes a complete data/ directory (index.json is rebuilt from the photos). */
export async function writeDataDir(dir: string, photos: readonly Photo[], config: ConfigInput = {}): Promise<void> {
  mkdirSync(dir, { recursive: true });
  await writeJsonFile(join(dir, "config.json"), config, configDocument);
  for (const [year, list] of groupPhotosByYear(photos)) await writeJsonFile(join(dir, photosFileName(year)), list, photosDocumentFor(year));
  await writeJsonFile(join(dir, "index.json"), buildIndex(photos, config), indexDocument);
}
