import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { buildIndex, groupPhotosByYear, indexDocument, photosDocumentFor, type Photo } from "@gallery/shared";
import { serializeDocument } from "@gallery/shared/node";
import { prng, syntheticPhotos } from "./fixtures.ts";

/** Gzipped total of index.json plus every photos-YYYY.json for the given photos. */
function measure(photos: Photo[]): { files: number; raw: number; gzipped: number } {
  const files = new Map<string, string>();
  for (const [year, group] of groupPhotosByYear(photos)) {
    files.set(`photos-${year}.json`, serializeDocument(group, photosDocumentFor(year)));
  }
  files.set("index.json", serializeDocument(buildIndex(photos, { featuredTags: [] }), indexDocument));
  const texts = [...files.values()];
  return {
    files: files.size,
    raw: texts.reduce((sum, t) => sum + Buffer.byteLength(t), 0),
    gzipped: texts.reduce((sum, t) => sum + gzipSync(t, { level: 9 }).length, 0),
  };
}

/** Random CJK text from a 3500-character range: compresses far worse than real prose. */
function cjk(rand: () => number, length: number): string {
  return Array.from({ length }, () => String.fromCodePoint(0x4e00 + Math.floor(rand() * 3500))).join("");
}

describe("output size", () => {
  it("AC-5.1: index.json plus all photos-*.json for 5000 photos stay within 1 MB gzipped", () => {
    const { files, raw, gzipped } = measure(syntheticPhotos(5000));
    console.info(`AC-5.1: ${files} files, raw ${raw} bytes, gzipped ${gzipped} bytes`);
    expect(gzipped).toBeLessThanOrEqual(1024 * 1024);
  });

  it("AC-5.1: measures a pessimistic data set (reported only, not asserted)", () => {
    const rand = prng(42);
    const tagPool = Array.from({ length: 300 }, (_, i) => `${cjk(rand, 2 + (i % 3))}${i}`);
    const photos = syntheticPhotos(5000).map((p) => {
      const tags = new Set<string>();
      while (tags.size < 5) tags.add(tagPool[Math.floor(rand() * tagPool.length)] as string);
      return {
        ...p,
        title: cjk(rand, 12),
        description: rand() < 0.4 ? cjk(rand, 60) : "",
        tags: [...tags],
      };
    });
    const { files, raw, gzipped } = measure(photos);
    const mb = (gzipped / 1024 / 1024).toFixed(3);
    console.info(`AC-5.1 pessimistic: ${files} files, raw ${raw} bytes, gzipped ${gzipped} bytes (${mb} MB, limit 1 MB)`);
    expect(gzipped).toBeGreaterThan(0);
  });
});
