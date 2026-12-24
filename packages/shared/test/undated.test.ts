import { describe, expect, it } from "vitest";
import {
  buildIndex,
  galleryIndexSchema,
  groupPhotosByYear,
  indexDocument,
  originalKey,
  photosDocumentFor,
  photosFileName,
  photoSchema,
  photosFileSchemaFor,
  photoYearKey,
  UNKNOWN_YEAR,
  withDerivedYear,
  yearFromPhotosFileName,
  type Photo,
} from "@gallery/shared";
import { md5Bytes, serializeDocument } from "@gallery/shared/node";
import { makePhoto } from "./fixtures.ts";

function photo(seed: string, takenAt: string, extra: Partial<Photo> = {}): Photo {
  const id = md5Bytes(seed);
  return makePhoto({ id, takenAt, original: { ...makePhoto().original, key: originalKey(id, "jpg", takenAt) }, ...extra });
}

interface Parsed {
  success: boolean;
  error?: { issues: { message: string; path: PropertyKey[] }[] };
}

const messagesOf = (r: Parsed): string[] =>
  r.success ? [] : (r.error?.issues ?? []).map((i) => `${i.path.map(String).join(".")}: ${i.message}`);

describe("buildIndex undatedCount", () => {
  const photos = [
    photo("a", "2026-01-01T00:00:00", { dateSource: "file" }),
    photo("b", "2026-02-01T00:00:00", { dateSource: "file" }),
    photo("c", "2026-03-01T00:00:00", { dateSource: "exif" }),
    photo("d", "2026-04-01T00:00:00", { dateSource: "file", hidden: true }),
    photo("e", "2024-01-01T00:00:00", { dateSource: "exif" }),
    photo("f", "2024-02-01T00:00:00", { dateSource: "manual" }),
    photo("g", "2022-01-01T00:00:00", { dateSource: "file" }),
    photo("h", "2023-01-01T00:00:00", { dateSource: "manual" }),
  ];

  it("AC-5.6: counts public file-dated photos only in undatedCount, mapping them to unknown and never under a year", () => {
    const idx = buildIndex(photos, {});
    expect(idx.years).toEqual([
      { year: 2026, count: 1 },
      { year: 2024, count: 2 },
      { year: 2023, count: 1 },
    ]);
    expect(idx.undatedCount).toBe(3);
    expect(idx.photoYears[md5Bytes("a")]).toBe(UNKNOWN_YEAR);
    expect(idx.photoYears[md5Bytes("b")]).toBe(UNKNOWN_YEAR);
    expect(idx.photoYears[md5Bytes("g")]).toBe(UNKNOWN_YEAR);
    expect(idx.photoYears[md5Bytes("c")]).toBe(2026);
    expect(md5Bytes("d") in idx.photoYears).toBe(false);
    expect(Object.values(idx.photoYears).filter((y) => y === UNKNOWN_YEAR)).toHaveLength(idx.undatedCount);
    expect(galleryIndexSchema.safeParse(idx).success).toBe(true);
    expect(Object.keys(idx)).toEqual(["years", "photoYears", "undatedCount", "tags", "cameras", "lenses", "featuredTags", "featuredLimit"]);
    const text = serializeDocument(idx, indexDocument);
    expect(text).toContain('"undatedCount": 3');
    expect(text).not.toContain("undatedYears");
  });

  it("AC-5.6: an index without undated public photos writes undatedCount 0", () => {
    const idx = buildIndex([photo("x", "2024-01-01T00:00:00"), photo("y", "2023-01-01T00:00:00", { dateSource: "file", hidden: true })]);
    expect(idx.undatedCount).toBe(0);
    expect(idx.years).toEqual([{ year: 2024, count: 1 }]);
  });
});

describe("galleryIndexSchema undatedCount", () => {
  const ids = [md5Bytes("1"), md5Bytes("2"), md5Bytes("3")];
  const base = {
    years: [{ year: 2024, count: 1 }],
    photoYears: { [ids[0] as string]: 2024, [ids[1] as string]: UNKNOWN_YEAR, [ids[2] as string]: UNKNOWN_YEAR },
    tags: [],
    cameras: [],
    lenses: [],
    featuredTags: [],
    featuredLimit: 8,
  };

  it("AC-5.6: accepts an index without undatedCount as 0", () => {
    const r = galleryIndexSchema.safeParse({ ...base, photoYears: { [ids[0] as string]: 2024 } });
    expect(r.success).toBe(true);
    expect(r.success && r.data.undatedCount).toBe(0);
  });

  it("AC-5.6: accepts an undatedCount equal to the unknown entries", () => {
    expect(galleryIndexSchema.safeParse({ ...base, undatedCount: 2 }).success).toBe(true);
  });

  it("AC-5.6: refuses a negative undatedCount, naming the field", () => {
    const msgs = messagesOf(galleryIndexSchema.safeParse({ ...base, undatedCount: -1 }));
    expect(msgs.some((m) => m.startsWith("undatedCount:"))).toBe(true);
  });

  it("AC-5.6: refuses a non-integer undatedCount, naming the field", () => {
    const msgs = messagesOf(galleryIndexSchema.safeParse({ ...base, undatedCount: 1.5 }));
    expect(msgs.some((m) => m.startsWith("undatedCount:"))).toBe(true);
  });

  it("AC-5.6: refuses an undatedCount that differs from the unknown entries of photoYears", () => {
    const msgs = messagesOf(galleryIndexSchema.safeParse({ ...base, undatedCount: 1 }));
    expect(msgs).toContain('undatedCount: undatedCount (1) must equal the number of "unknown" entries in photoYears (2)');
    // Without the field it parses as 0, which the two unknown entries contradict.
    expect(messagesOf(galleryIndexSchema.safeParse(base)).join("\n")).toContain("undatedCount (0)");
  });

  it("AC-5.6: refuses the removed undatedYears field", () => {
    expect(galleryIndexSchema.safeParse({ ...base, undatedCount: 2, undatedYears: [] }).success).toBe(false);
  });
});

describe("photo and photo file schemas for undated photos", () => {
  it("AC-5.6: the photo schema refuses a file-dated record with a year and another record without one", () => {
    const undated = photo("u", "2026-11-03T10:00:00", { dateSource: "file" });
    expect(undated.year).toBeUndefined();
    expect(photoSchema.safeParse(undated).success).toBe(true);
    expect(messagesOf(photoSchema.safeParse({ ...undated, year: 2026 }))).toContain('year: must be omitted when dateSource is "file" (no EXIF date)');
    for (const dateSource of ["exif", "manual"] as const) {
      const noYear: Partial<Photo> = photo("v", "2020-01-01T00:00:00", { dateSource });
      delete noYear.year;
      expect(messagesOf(photoSchema.safeParse(noYear))).toContain(`year: is required when dateSource is "${dateSource}"`);
    }
  });

  it("AC-5.6: photos-unknown.json refuses a record with a year and photos-<YYYY>.json one without", () => {
    const undated = photo("u", "2026-11-03T10:00:00", { dateSource: "file" });
    const dated = photo("d", "2026-11-03T10:00:00");
    expect(photosFileSchemaFor(UNKNOWN_YEAR).safeParse([undated]).success).toBe(true);
    expect(messagesOf(photosFileSchemaFor(UNKNOWN_YEAR).safeParse([dated]))).toContain("0.year: must be omitted in photos-unknown.json");
    expect(photosFileSchemaFor(2026).safeParse([dated]).success).toBe(true);
    expect(messagesOf(photosFileSchemaFor(2026).safeParse([undated]))).toContain("0.year: must be 2026 in photos-2026.json");
    expect(() => serializeDocument([dated], photosDocumentFor(UNKNOWN_YEAR), "photos-unknown.json")).toThrow(/photos-unknown\.json/);
  });

  it("AC-5.6: file name helpers, grouping and year derivation know photos-unknown.json", () => {
    expect(photosFileName(UNKNOWN_YEAR)).toBe("photos-unknown.json");
    expect(photosFileName(2024)).toBe("photos-2024.json");
    expect(yearFromPhotosFileName("photos-unknown.json")).toBe(UNKNOWN_YEAR);
    expect(yearFromPhotosFileName("photos-2024.json")).toBe(2024);
    expect(yearFromPhotosFileName("photos-x.json")).toBeUndefined();
    const undated = photo("u", "2026-11-03T10:00:00", { dateSource: "file" });
    const dated = photo("d", "2024-11-03T10:00:00");
    expect(photoYearKey(undated)).toBe(UNKNOWN_YEAR);
    expect([...groupPhotosByYear([undated, dated]).keys()]).toEqual([2024, UNKNOWN_YEAR]);
    const manual = withDerivedYear({ ...undated, dateSource: "manual" as const, takenAt: "2019-05-05T05:05:05" });
    expect(manual.year).toBe(2019);
    const back = withDerivedYear({ ...dated, dateSource: "file" as const });
    expect("year" in back).toBe(false);
  });
});
