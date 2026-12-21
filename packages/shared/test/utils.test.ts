import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  SchemaValidationError,
  buildIndex,
  derivativeKey,
  downloadKey,
  effectiveFeaturedTags,
  extensionOf,
  galleryIndexSchema,
  isIsoInstant,
  isTakenAt,
  normalizeTag,
  normalizeTags,
  originalKey,
  resolveTag,
  type LedgerEntry,
} from "@gallery/shared";
import { appendLedgerEntries, latestByMd5, md5Bytes, md5File, parseLedger, readLedgerFile } from "@gallery/shared/node";
import { makePhoto } from "./fixtures.ts";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "shared-utils-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("time formats", () => {
  it("accepts takenAt with and without offset, instants only with offset", () => {
    expect(isTakenAt("2024-05-01T10:20:30")).toBe(true);
    expect(isTakenAt("2024-05-01T10:20:30.123+08:00")).toBe(true);
    expect(isTakenAt("2024-05-01 10:20:30")).toBe(false);
    expect(isTakenAt("2023-02-29T00:00:00")).toBe(false);
    expect(isTakenAt("2024-02-29T00:00:00")).toBe(true);
    expect(isTakenAt("2024-05-01T24:00:00")).toBe(false);
    expect(isTakenAt("2024-05-01T10:00:00+15:00")).toBe(false);
    expect(isIsoInstant("2024-05-01T10:20:30Z")).toBe(true);
    expect(isIsoInstant("2024-05-01T10:20:30")).toBe(false);
  });
});

describe("tags", () => {
  it("normalizes width, case and whitespace", () => {
    expect(normalizeTag("  Ｔａｉｐｅｉ　 Night ")).toBe("taipei night");
    expect(normalizeTag("   ")).toBe("");
  });

  it("resolves aliases to canonical tags, dedupes and sorts", () => {
    const aliases = { 台北: ["taipei", "臺北"], cat: ["貓"] };
    expect(resolveTag("Taipei", aliases)).toBe("台北");
    expect(resolveTag("dog", aliases)).toBe("dog");
    expect(normalizeTags(["貓", "Cat", "臺北", "", "sea", "TAIPEI"], aliases)).toEqual(["cat", "sea", "台北"]);
  });
});

describe("keys and md5", () => {
  it("builds S3 keys from the local year and month", () => {
    const id = md5Bytes("k");
    expect(originalKey(id, "JPG", "2024-12-31T23:30:00-05:00")).toBe(`originals/2024/12/${id}.jpg`);
    expect(downloadKey(`originals/2024/12/${id}.jpg`)).toBe(`downloads/2024/12/${id}.jpg`);
    expect(() => downloadKey("thumb/x.webp")).toThrow();
    expect(derivativeKey("thumb", id)).toBe(`thumb/${id}.webp`);
    expect(extensionOf("IMG_0001.HEIC")).toBe("heic");
    expect(extensionOf("noext")).toBe("");
  });

  it("hashes bytes and files identically", async () => {
    const file = join(dir, "a.bin");
    writeFileSync(file, "hello");
    expect(md5Bytes("hello")).toBe("5d41402abc4b2a76b9719d911017c592");
    expect(await md5File(file)).toBe("5d41402abc4b2a76b9719d911017c592");
  });
});

describe("ledger", () => {
  const id = md5Bytes("l");
  const entry = (status: LedgerEntry["status"], at: string): LedgerEntry => ({
    md5: id,
    file: "DSCF0001.JPG",
    bytes: 5,
    key: originalKey(id, "jpg", "2024-01-01T00:00:00"),
    status,
    at,
    v: 1,
  });

  it("appends canonical lines and the last entry per md5 wins", async () => {
    const file = join(dir, "ledger.jsonl");
    await appendLedgerEntries(file, [entry("failed", "2026-01-01T00:00:00Z")]);
    await appendLedgerEntries(file, [entry("done", "2026-01-02T00:00:00Z")]);
    const text = readFileSync(file, "utf8");
    expect(text.split("\n")).toHaveLength(3);
    expect(text.startsWith('{"at":')).toBe(true);
    const { entries } = await readLedgerFile(file);
    expect(latestByMd5(entries).get(id)?.status).toBe("done");
  });

  it("skips a torn final line on read and drops it before the next append", async () => {
    const file = join(dir, "ledger.jsonl");
    await appendLedgerEntries(file, [entry("done", "2026-01-01T00:00:00Z")]);
    writeFileSync(file, `${readFileSync(file, "utf8")}{"at":"2026`, { flag: "w" });
    expect((await readLedgerFile(file)).droppedPartialLine).toBe(true);
    await appendLedgerEntries(file, [entry("ignored", "2026-01-03T00:00:00Z")]);
    const after = await readLedgerFile(file);
    expect(after.droppedPartialLine).toBe(false);
    expect(after.entries.map((e) => e.status)).toEqual(["done", "ignored"]);
    expect(readFileSync(file, "utf8")).not.toContain('{"at":"2026\n');
  });

  it("drops a torn line when it is the only content of the file", async () => {
    const file = join(dir, "ledger.jsonl");
    writeFileSync(file, '{"at":"20');
    await appendLedgerEntries(file, [entry("done", "2026-01-01T00:00:00Z")]);
    const after = await readLedgerFile(file);
    expect(after).toMatchObject({ droppedPartialLine: false });
    expect(after.entries).toHaveLength(1);
  });

  it("rejects invalid entries with the line number", () => {
    expect(() => parseLedger('{"md5":"x"}\n')).toThrow(SchemaValidationError);
    expect(() => parseLedger('{"md5":"x"}\n')).toThrow(/line 1/);
  });

  it("treats a missing ledger file as empty", async () => {
    expect(await readLedgerFile(join(dir, "none.jsonl"))).toEqual({ entries: [], droppedPartialLine: false });
  });
});

describe("buildIndex", () => {
  const p = (seed: string, takenAt: string, extra: Parameters<typeof makePhoto>[0] = {}) => {
    const id = md5Bytes(seed);
    return makePhoto({ id, takenAt, original: { ...makePhoto().original, key: originalKey(id, "jpg", takenAt) }, ...extra });
  };

  it("counts only visible photos and records photoYears", () => {
    const photos = [
      p("a", "2024-12-31T23:30:00-05:00", { tags: ["cat", "sea"] }),
      p("b", "2023-06-01T00:00:00", { tags: ["cat"], exif: { camera: "Ricoh GR III" } }),
      p("c", "2023-07-01T00:00:00", { tags: ["sea"], exif: {} }),
      p("d", "2022-01-01T00:00:00", { tags: ["secret"], hidden: true, exif: { camera: "Hidden Cam" } }),
    ];
    const idx = buildIndex(photos, { featuredTags: ["sea"], featuredLimit: 3 });
    expect(galleryIndexSchema.safeParse(idx).success).toBe(true);
    expect(idx.years).toEqual([
      { year: 2024, count: 1 },
      { year: 2023, count: 2 },
    ]);
    expect(Object.keys(idx.photoYears)).toHaveLength(3);
    expect(idx.photoYears[md5Bytes("a")]).toBe(2024);
    expect(idx.photoYears[md5Bytes("d")]).toBeUndefined();
    expect(idx.tags).toEqual([
      { name: "cat", count: 2 },
      { name: "sea", count: 2 },
    ]);
    expect(idx.cameras).toEqual([
      { name: "Fujifilm X-T5", count: 1 },
      { name: "Ricoh GR III", count: 1 },
    ]);
    expect(idx.lenses).toEqual([{ name: "XF16-55mmF2.8 R LM WR", count: 1 }]);
    expect(JSON.stringify(idx)).not.toContain("secret");
    expect(idx.featuredTags).toEqual(["sea"]);
    expect(idx.featuredLimit).toBe(3);
  });

  it("rejects duplicate ids", () => {
    const a = p("a", "2024-01-01T00:00:00");
    expect(() => buildIndex([a, a])).toThrow(/Duplicate/);
  });

  it("throws SchemaValidationError with the field path for an invalid config", () => {
    const err = (() => {
      try {
        buildIndex([], { featuredLimit: -1 });
      } catch (e) {
        return e;
      }
    })();
    expect(err).toBeInstanceOf(SchemaValidationError);
    expect((err as SchemaValidationError).issues).toContainEqual(expect.objectContaining({ path: "featuredLimit", code: "too_small" }));
  });

  it("falls back to the most used tags when featuredTags is empty", () => {
    const tags = [
      { name: "a", count: 3 },
      { name: "b", count: 2 },
      { name: "c", count: 1 },
    ];
    expect(effectiveFeaturedTags({ featuredTags: [], featuredLimit: 2, tags })).toEqual(["a", "b"]);
    expect(effectiveFeaturedTags({ featuredTags: ["c", "a", "b"], featuredLimit: 2, tags })).toEqual(["c", "a"]);
  });

  it("skips featured tags that no visible photo uses", () => {
    const tags = [
      { name: "a", count: 3 },
      { name: "b", count: 0 },
    ];
    expect(effectiveFeaturedTags({ featuredTags: ["gone", "b", "a"], featuredLimit: 2, tags })).toEqual(["a"]);
    expect(effectiveFeaturedTags({ featuredTags: [], featuredLimit: 5, tags })).toEqual(["a"]);
  });
});
