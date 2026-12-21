import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  LICENSES,
  SchemaValidationError,
  aliasesSchema,
  configDocument,
  configSchema,
  deriveYear,
  galleryIndexSchema,
  ledgerEntrySchema,
  originalKey,
  photoSchema,
  photosDocumentFor,
  syncStateSchema,
  type Photo,
  type ValidationIssue,
} from "@gallery/shared";
import { md5Bytes, serializeDocument, writeJsonFile } from "@gallery/shared/node";
import { photosDocument } from "../src/canonical.ts";
import { makePhoto } from "./fixtures.ts";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "shared-schema-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function issueList(value: unknown): ValidationIssue[] {
  try {
    serializeDocument(value, photosDocument, "photos-2024.json");
  } catch (e) {
    if (e instanceof SchemaValidationError) return [...e.issues];
    throw e;
  }
  return [];
}

function issuesOf(value: unknown): string[] {
  try {
    serializeDocument(value, photosDocument, "photos-2024.json");
  } catch (e) {
    if (e instanceof SchemaValidationError) return e.issues.map((i) => `${i.path}: ${i.message}`);
    throw e;
  }
  return [];
}

describe("photo schema", () => {
  it("accepts a complete valid photo", () => {
    expect(photoSchema.safeParse(makePhoto()).success).toBe(true);
  });

  it("AC-5.3: rejects writing invalid data with a clear message naming file and field, leaving the file untouched", async () => {
    const file = join(dir, "photos-2024.json");
    writeFileSync(file, "[]\n");
    const bad = { ...makePhoto(), width: -1 };
    const err = await writeJsonFile(file, [bad], photosDocument).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(SchemaValidationError);
    const message = (err as Error).message;
    expect(message).toContain(file);
    expect(message).toContain("[0].width");
    expect(readFileSync(file, "utf8")).toBe("[]\n");
  });

  it.each<[string, (p: Photo) => unknown, string, string]>([
    ["id that is not an MD5", (p) => ({ ...p, id: "abc" }), "[0].id", "invalid_format"],
    ["takenAt that is not ISO", (p) => ({ ...p, takenAt: "2024:05:01 10:20:30" }), "[0].takenAt", "custom"],
    ["impossible calendar date", (p) => ({ ...p, takenAt: "2024-02-30T10:00:00" }), "[0].takenAt", "custom"],
    ["unknown dateSource", (p) => ({ ...p, dateSource: "guess" }), "[0].dateSource", "invalid_value"],
    ["unknown top-level field", (p) => ({ ...p, country: "TW" }), "[0]", "unrecognized_keys"],
    ["null instead of omitted exif field", (p) => ({ ...p, exif: { camera: null } }), "[0].exif.camera", "invalid_type"],
    ["geo not rounded to 3 decimals", (p) => ({ ...p, geo: { lat: 25.03312, lng: 121.5 } }), "[0].geo.lat", "custom"],
    ["geoOverride not rounded to 3 decimals", (p) => ({ ...p, geoOverride: { lat: 25.034, lng: 121.5644722 } }), "[0].geoOverride.lng", "custom"],
    ["original.key for another id", (p) => ({ ...p, original: { ...p.original, key: originalKey(md5Bytes("x"), "jpg", p.takenAt) } }), "[0].original.key", "custom"],
    ["original name with a directory", (p) => ({ ...p, original: { ...p.original, name: "/photos/DSCF0001.JPG" } }), "[0].original.name", "custom"],
    ["tags that are not normalized", (p) => ({ ...p, tags: ["Taipei "] }), "[0].tags[0]", "custom"],
    ["duplicate tags", (p) => ({ ...p, tags: ["cat", "cat"] }), "[0].tags", "custom"],
    ["missing hidden", (p) => ({ ...p, hidden: undefined }), "[0].hidden", "invalid_type"],
    ["uploadedAt without offset", (p) => ({ ...p, uploadedAt: "2026-01-02T03:04:05" }), "[0].uploadedAt", "custom"],
    [
      "companion without its own md5",
      (p) => ({ ...p, companion: { name: "DSCF0001.RAF", ext: "raf", bytes: 1, key: originalKey(p.id, "raf", p.takenAt) } }),
      "[0].companion.md5",
      "invalid_type",
    ],
  ])("AC-5.3: rejects %s", (_name, mutate, path, code) => {
    expect(issueList([mutate(makePhoto())])).toContainEqual(expect.objectContaining({ path, code }));
  });

  it("AC-5.3: rejects duplicate ids and mixed years in one photos file", () => {
    const a = makePhoto();
    expect(issuesOf([a, a]).join("\n")).toContain("duplicate photo id");
    const b = makePhoto({ id: md5Bytes("b"), takenAt: "2023-01-01T00:00:00" });
    const other = { ...b, original: { ...b.original, key: originalKey(b.id, "jpg", b.takenAt) } };
    expect(issuesOf([a, other]).join("\n")).toContain("share year");
    expect(() => serializeDocument([a], photosDocumentFor(2023), "photos-2023.json")).toThrow(/must be 2023/);
  });

  it("AC-14.2: rejects a photo without license", () => {
    const p: Partial<Photo> = makePhoto();
    delete p.license;
    const issues = issuesOf([p]);
    expect(issues.some((i) => i.startsWith("[0].license"))).toBe(true);
  });

  it("AC-14.2: rejects a license outside the enum and accepts every listed code", () => {
    expect(issuesOf([{ ...makePhoto(), license: "cc-by" }]).some((i) => i.startsWith("[0].license"))).toBe(true);
    expect(issuesOf([{ ...makePhoto(), license: "BY" }]).length).toBeGreaterThan(0);
    for (const license of LICENSES) expect(issuesOf([makePhoto({ license })])).toEqual([]);
  });

  it("AC-4.4: year is the local-time year, even when UTC is already the next year", () => {
    expect(deriveYear("2024-12-31T23:30:00-05:00")).toBe(2024);
    expect(deriveYear("2025-01-01T00:30:00+09:00")).toBe(2025);
    expect(deriveYear("2024-12-31T23:30:00")).toBe(2024);
    expect(deriveYear("2024-12-31T23:30:00.123Z")).toBe(2024);
    const p = makePhoto({ takenAt: "2024-12-31T23:30:00-05:00" });
    expect(p.year).toBe(2024);
    expect(photoSchema.safeParse(p).success).toBe(true);
  });

  it("AC-4.4: rejects a year that does not match the local year of takenAt", () => {
    const p = makePhoto({ takenAt: "2024-12-31T23:30:00-05:00" });
    expect(issuesOf([{ ...p, year: 2025 }]).join("\n")).toContain("year");
  });

  it("rejects a companion whose md5 equals the photo id", () => {
    const base = makePhoto();
    const companion = { md5: base.id, name: "DSCF0001.RAF", ext: "raf", bytes: 1, key: originalKey(base.id, "raf", base.takenAt) };
    expect(issueList([{ ...base, companion }])).toContainEqual(expect.objectContaining({ path: "[0].companion.md5" }));
  });

  it("accepts optional geo, geoOverride and companion, and omitted exif fields", () => {
    const base = makePhoto();
    const p = makePhoto({
      exif: {},
      geo: { lat: 25.033, lng: 121.565 },
      geoOverride: { lat: 25.034, lng: 121.564 },
      companion: { md5: md5Bytes("raw"), name: "DSCF0001.RAF", ext: "raf", bytes: 1, key: originalKey(base.id, "raf", base.takenAt) },
    });
    expect(photoSchema.safeParse(p).success).toBe(true);
  });
});

describe("ledger entry schema", () => {
  const id = md5Bytes("ledger");
  const entry = { md5: id, file: "2024/DSCF0001.JPG", bytes: 10, key: originalKey(id, "jpg", "2024-05-01T00:00:00"), status: "done", at: "2026-01-01T00:00:00Z", v: 1 };

  it("accepts a valid entry with an optional error", () => {
    expect(ledgerEntrySchema.safeParse(entry).success).toBe(true);
    expect(ledgerEntrySchema.safeParse({ ...entry, status: "failed", error: "timeout" }).success).toBe(true);
  });

  it("accepts a RAW companion entry whose md5 differs from the photo id in its key", () => {
    const rawMd5 = md5Bytes("raw-companion");
    expect(ledgerEntrySchema.safeParse({ ...entry, md5: rawMd5, file: "DSCF0001.RAF", key: originalKey(id, "raf", "2024-05-01T00:00:00") }).success).toBe(true);
  });

  it("still rejects a key that does not have the originals/YYYY/MM/<md5>.<ext> shape", () => {
    expect(ledgerEntrySchema.safeParse({ ...entry, key: "originals/2024/05/abc.jpg" }).success).toBe(false);
    expect(ledgerEntrySchema.safeParse({ ...entry, key: `thumb/${id}.webp` }).success).toBe(false);
  });

  it.each(["/photos/DSCF0001.JPG", "C:\\photos\\a.jpg", "~/a.jpg", "../a.jpg", "a\\b.jpg"])("rejects absolute or escaping path %s", (file) => {
    expect(ledgerEntrySchema.safeParse({ ...entry, file }).success).toBe(false);
  });

  it("rejects a missing or unknown version and unknown status", () => {
    expect(ledgerEntrySchema.safeParse({ ...entry, v: undefined }).success).toBe(false);
    expect(ledgerEntrySchema.safeParse({ ...entry, v: 2 }).success).toBe(false);
    expect(ledgerEntrySchema.safeParse({ ...entry, status: "deleted" }).success).toBe(false);
  });
});

describe("config schema", () => {
  it("applies defaults: featuredLimit 8, defaultLicense by-nc-sa, empty featuredTags", () => {
    expect(configSchema.parse({})).toEqual({ featuredTags: [], featuredLimit: 8, defaultLicense: "by-nc-sa" });
  });

  it("AC-14.2: rejects a defaultLicense outside the enum", () => {
    expect(() => serializeDocument({ defaultLicense: "gpl" }, configDocument, "config.json")).toThrow(/defaultLicense/);
  });

  it("rejects unknown keys, non-http creatorUrl and bad featuredLimit", () => {
    expect(configSchema.safeParse({ featuredTag: [] }).success).toBe(false);
    expect(configSchema.safeParse({ creatorUrl: "javascript:alert(1)" }).success).toBe(false);
    expect(configSchema.safeParse({ creatorUrl: "https://example.com/me" }).success).toBe(true);
    expect(configSchema.safeParse({ featuredLimit: 2.5 }).success).toBe(false);
  });
});

describe("aliases schema", () => {
  it("accepts canonical -> alias lists", () => {
    expect(aliasesSchema.safeParse({ 台北: ["taipei", "臺北"], cat: ["貓"] }).success).toBe(true);
  });

  it("rejects an alias that is also canonical, listed twice, or equal to its key", () => {
    expect(aliasesSchema.safeParse({ a: ["b"], b: [] }).success).toBe(false);
    expect(aliasesSchema.safeParse({ a: ["x"], b: ["x"] }).success).toBe(false);
    expect(aliasesSchema.safeParse({ a: ["a"] }).success).toBe(false);
    expect(aliasesSchema.safeParse({ A: ["x"] }).success).toBe(false);
  });
});

describe("index and sync-state schemas", () => {
  it("rejects index year counts that disagree with photoYears", () => {
    const id = md5Bytes("i");
    const base = { photoYears: { [id]: 2024 }, tags: [], cameras: [], lenses: [], featuredTags: [], featuredLimit: 8 };
    expect(galleryIndexSchema.safeParse({ ...base, years: [{ year: 2024, count: 1 }] }).success).toBe(true);
    expect(galleryIndexSchema.safeParse({ ...base, years: [{ year: 2024, count: 2 }] }).success).toBe(false);
  });

  it("validates the sync-state snapshot shape", () => {
    const id = md5Bytes("s");
    expect(syncStateSchema.safeParse({ v: 1, photos: { [id]: { downloadable: true, hidden: false, ignored: false } } }).success).toBe(true);
    expect(syncStateSchema.safeParse({ v: 1, photos: { [id]: { downloadable: true, hidden: false } } }).success).toBe(false);
    expect(syncStateSchema.safeParse({ v: 1, photos: { nope: { downloadable: true, hidden: false, ignored: false } } }).success).toBe(false);
  });
});
