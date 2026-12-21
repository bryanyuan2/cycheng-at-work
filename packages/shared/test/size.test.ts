import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { buildIndex, groupPhotosByYear, indexDocument, photosDocumentFor, serializeDocument } from "../src/index.ts";
import { syntheticPhotos } from "./fixtures.ts";

describe("output size", () => {
  it("AC-5.1: index.json plus all photos-*.json for 5000 photos stay within 1 MB gzipped", () => {
    const photos = syntheticPhotos(5000);
    const files = new Map<string, string>();
    for (const [year, group] of groupPhotosByYear(photos)) {
      files.set(`photos-${year}.json`, serializeDocument(group, photosDocumentFor(year)));
    }
    files.set("index.json", serializeDocument(buildIndex(photos, { featuredTags: ["cat"] }), indexDocument));

    const gzipped = [...files.values()].reduce((sum, text) => sum + gzipSync(text, { level: 9 }).length, 0);
    const raw = [...files.values()].reduce((sum, text) => sum + Buffer.byteLength(text), 0);
    console.info(`AC-5.1: ${files.size} files, raw ${raw} bytes, gzipped ${gzipped} bytes`);
    expect(gzipped).toBeLessThanOrEqual(1024 * 1024);
  });
});
