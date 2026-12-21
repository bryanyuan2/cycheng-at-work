import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  aliasesDocument,
  compareTakenAt,
  configDocument,
  groupPhotosByYear,
  originalKey,
  sortPhotos,
  stableStringify,
  type Photo,
} from "@gallery/shared";
import { md5Bytes, parseDocument, serializeDocument, writeJsonFile } from "@gallery/shared/node";
import { photosDocument } from "../src/canonical.ts";
import { localTimeKey } from "../src/time.ts";
import { makePhoto, syntheticPhotos } from "./fixtures.ts";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "shared-canonical-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function shuffleKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(shuffleKeys);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).reverse().map(([k, v]) => [k, shuffleKeys(v)]));
  }
  return value;
}

function at(takenAt: string, seed: string): Photo {
  const id = md5Bytes(seed);
  return makePhoto({ id, takenAt, original: { ...makePhoto().original, key: originalKey(id, "jpg", takenAt) } });
}

describe("canonical serialization", () => {
  const photos = groupPhotosByYear(syntheticPhotos(300)).get(2015) ?? [];

  it("AC-5.2: re-saving unchanged photos produces byte-identical output", () => {
    const first = serializeDocument(photos, photosDocument);
    const reloaded = parseDocument(first, photosDocument);
    expect(serializeDocument(reloaded, photosDocument)).toBe(first);
  });

  it("AC-5.2: key order, record order and tag order of the input do not change the output", () => {
    const first = serializeDocument(photos, photosDocument);
    const scrambled = [...photos].reverse().map((p) => shuffleKeys({ ...p, tags: [...p.tags].reverse() }));
    expect(serializeDocument(scrambled, photosDocument)).toBe(first);
  });

  it("AC-5.2: editing one photo changes only that photo's lines", () => {
    const before = serializeDocument(photos, photosDocument).split("\n");
    const target = photos[5] as Photo;
    const edited = photos.map((p) => (p.id === target.id ? { ...p, title: "edited title" } : p));
    const after = serializeDocument(edited, photosDocument).split("\n");
    expect(after.length).toBe(before.length);
    const changed = after.flatMap((line, i) => (line !== before[i] ? [line] : []));
    expect(changed).toEqual([`    "title": "edited title",`]);
  });

  it("AC-5.2: writing an unchanged file leaves it untouched", async () => {
    const file = join(dir, "photos-2015.json");
    expect((await writeJsonFile(file, photos, photosDocument)).written).toBe(true);
    const text = readFileSync(file, "utf8");
    const mtime = statSync(file).mtimeMs;
    const reloaded = parseDocument(text, photosDocument);
    expect((await writeJsonFile(file, shuffleKeys(reloaded), photosDocument)).written).toBe(false);
    expect(readFileSync(file, "utf8")).toBe(text);
    expect(statSync(file).mtimeMs).toBe(mtime);
  });

  it("sorts object keys at every level and ends with a newline", () => {
    expect(stableStringify({ b: 1, a: { d: 2, c: [3, { f: 1, e: 0 }] }, u: undefined })).toBe(
      '{\n  "a": {\n    "c": [\n      3,\n      {\n        "e": 0,\n        "f": 1\n      }\n    ],\n    "d": 2\n  },\n  "b": 1\n}\n',
    );
  });

  it("keeps featuredTags order in config and sorts alias lists", () => {
    const cfg = serializeDocument({ featuredTags: ["sea", "cat"] }, configDocument);
    expect((JSON.parse(cfg) as { featuredTags: unknown }).featuredTags).toEqual(["sea", "cat"]);
    const aliases = serializeDocument({ 台北: ["臺北", "taipei"] }, aliasesDocument);
    expect(JSON.parse(aliases)).toEqual({ 台北: ["taipei", "臺北"] });
  });
});

describe("sorting by local time", () => {
  it("AC-5.4: mixed offset and no-offset values sort by local time string, not by instant", () => {
    const input = [
      at("2024-03-01T09:00:00-05:00", "a"), // 14:00Z, local 09:00
      at("2024-03-01T08:30:00", "b"), // no offset, local 08:30
      at("2024-03-01T10:00:00+09:00", "c"), // 01:00Z, local 10:00
      at("2024-03-01T09:00:00.5", "d"), // local 09:00:00.5
      at("2024-03-01T09:00:00Z", "e"), // local 09:00
      at("2024-02-29T23:59:59+14:00", "f"),
    ];
    const sorted = sortPhotos(input).map((p) => p.takenAt);
    const expected = input
      .map((p) => p.takenAt)
      .sort((x, y) => (localTimeKey(x) < localTimeKey(y) ? -1 : localTimeKey(x) > localTimeKey(y) ? 1 : 0));
    expect(sorted).toEqual(expected);
    expect(sorted[0]).toBe("2024-02-29T23:59:59+14:00");
    expect(sorted.at(-1)).toBe("2024-03-01T10:00:00+09:00");
    expect(sorted.indexOf("2024-03-01T09:00:00.5")).toBeGreaterThan(sorted.indexOf("2024-03-01T09:00:00-05:00"));
  });

  it("AC-5.4: sorting 1000 mixed records equals ordering by the local time string without offset", () => {
    const photos = syntheticPhotos(1000, 7);
    const stripOffset = (s: string) => s.replace(/(Z|[+-]\d{2}:\d{2})$/, "");
    const sorted = sortPhotos(photos);
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1] as Photo;
      const cur = sorted[i] as Photo;
      expect(stripOffset(prev.takenAt) <= stripOffset(cur.takenAt)).toBe(true);
    }
    expect(new Set(photos.map((p) => /([+-]\d{2}:\d{2})$/.test(p.takenAt))).size).toBe(2);
  });

  it("AC-5.4: ties on local time are broken by id so order is stable", () => {
    const a = at("2024-03-01T09:00:00+08:00", "tie-1");
    const b = at("2024-03-01T09:00:00", "tie-2");
    expect(compareTakenAt(a.takenAt, b.takenAt)).toBe(0);
    expect(sortPhotos([a, b]).map((p) => p.id)).toEqual(sortPhotos([b, a]).map((p) => p.id));
  });
});
