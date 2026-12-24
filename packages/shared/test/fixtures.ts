// Synthetic photo records for tests. No real photo data; ids are MD5s of counters.
// Must stay runnable by plain `node` (type stripping only), since a child process imports it.

import { md5Bytes } from "../src/md5.ts";
import { originalKey } from "../src/keys.ts";
import { deriveYear } from "../src/time.ts";
import type { Photo } from "../src/schemas.ts";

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

const CAMERAS = ["Fujifilm X-T5", "Fujifilm X100V", "Sony ILCE-7M4", "Apple iPhone 15 Pro", "Ricoh GR III"];
const LENSES = ["XF16-55mmF2.8 R LM WR", "XF35mmF1.4 R", "FE 24-70mm F2.8 GM II", "iPhone 15 Pro back camera 6.86mm f/1.78"];
const TAGS = ["台北", "台南", "花蓮", "東京", "京都", "family", "cat", "street", "sunset", "mountain", "sea", "food", "night", "travel", "festival", "train", "flower", "architecture", "portrait", "snow"];
const WORDS = ["morning", "walk", "along", "the", "river", "old", "street", "market", "light", "rain", "after", "temple", "harbor", "view", "from", "hill", "老街", "夕陽", "山路", "海邊"];

/**
 * Realistic synthetic data set: spread over 2005-2026, mixed offsets, some titles,
 * descriptions, tags, geo, companions, hidden and downloadable photos.
 */
export function syntheticPhotos(count: number, seed = 1): Photo[] {
  const rand = prng(seed);
  const pick = <T>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length)] as T;
  const words = (n: number) => Array.from({ length: n }, () => pick(WORDS)).join(" ");
  const pad = (n: number) => String(n).padStart(2, "0");
  const photos: Photo[] = [];
  for (let i = 0; i < count; i++) {
    const id = md5Bytes(`synthetic-${seed}-${i}`);
    const year = 2005 + Math.floor(rand() * 22);
    const offsetRoll = rand();
    const offset = offsetRoll < 0.5 ? "+08:00" : offsetRoll < 0.7 ? "+09:00" : offsetRoll < 0.8 ? "-05:00" : "";
    const takenAt =
      `${year}-${pad(1 + Math.floor(rand() * 12))}-${pad(1 + Math.floor(rand() * 28))}` +
      `T${pad(Math.floor(rand() * 24))}:${pad(Math.floor(rand() * 60))}:${pad(Math.floor(rand() * 60))}${offset}`;
    const portrait = rand() < 0.3;
    const [w, h] = portrait ? [4000, 6000] : [6000, 4000];
    const scale = (s: number) => (portrait ? { width: Math.round((s * 2) / 3), height: s } : { width: s, height: Math.round((s * 2) / 3) });
    const isRawPair = rand() < 0.15;
    const tagCount = Math.floor(rand() * 5);
    const dateSource = rand() < 0.95 ? "exif" : "file";
    const photo: Photo = {
      id,
      takenAt,
      ...(dateSource === "file" ? {} : { year }),
      dateSource,
      width: w,
      height: h,
      exif: rand() < 0.9 ? { camera: pick(CAMERAS), lens: pick(LENSES) } : {},
      original: {
        name: `DSCF${String(i).padStart(4, "0")}.JPG`,
        ext: "jpg",
        mime: "image/jpeg",
        bytes: 3_000_000 + Math.floor(rand() * 20_000_000),
        key: originalKey(id, "jpg", takenAt),
      },
      source: "direct",
      sizes: { thumb: scale(480), medium: scale(1200), large: scale(2048) },
      title: rand() < 0.4 ? words(3 + Math.floor(rand() * 4)) : "",
      description: rand() < 0.15 ? words(10 + Math.floor(rand() * 15)) : "",
      tags: [...new Set(Array.from({ length: tagCount }, () => pick(TAGS)))],
      hidden: rand() < 0.03,
      uploadedAt: `2026-0${1 + Math.floor(rand() * 9)}-1${Math.floor(rand() * 9)}T12:00:00.000Z`,
      downloadable: rand() < 0.1,
      license: rand() < 0.9 ? "by-nc-sa" : "by",
    };
    if (rand() < 0.6) {
      photo.geo = { lat: Math.round((21 + rand() * 25) * 1000) / 1000, lng: Math.round((120 + rand() * 20) * 1000) / 1000 };
    }
    if (isRawPair) {
      photo.companion = { md5: md5Bytes(`synthetic-raw-${seed}-${i}`), name: `DSCF${String(i).padStart(4, "0")}.RAF`, ext: "raf", bytes: 50_000_000, key: originalKey(id, "raf", takenAt) };
    }
    photos.push(photo);
  }
  return photos;
}
