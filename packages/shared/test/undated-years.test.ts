import { describe, expect, it } from "vitest";
import { buildIndex, galleryIndexSchema, originalKey, type Photo } from "@gallery/shared";
import { md5Bytes } from "@gallery/shared/node";
import { makePhoto } from "./fixtures.ts";

function photo(seed: string, takenAt: string, extra: Partial<Photo> = {}): Photo {
  const id = md5Bytes(seed);
  return makePhoto({ id, takenAt, original: { ...makePhoto().original, key: originalKey(id, "jpg", takenAt) }, ...extra });
}

describe("buildIndex undatedYears", () => {
  it("AC-5.6: lists public file-dated photos per year, newest first, skipping years with none and hidden photos", () => {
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
    const idx = buildIndex(photos, {});
    expect(idx.undatedYears).toEqual([
      { year: 2026, count: 2 },
      { year: 2022, count: 1 },
    ]);
    expect(galleryIndexSchema.safeParse(idx).success).toBe(true);
    expect(Object.keys(idx)).toEqual(["years", "photoYears", "undatedYears", "tags", "cameras", "lenses", "featuredTags", "featuredLimit"]);
  });

  it("AC-5.6: an index with no file-dated public photo has an empty undatedYears", () => {
    const idx = buildIndex([photo("x", "2024-01-01T00:00:00"), photo("y", "2023-01-01T00:00:00", { dateSource: "file", hidden: true })]);
    expect(idx.undatedYears).toEqual([]);
  });
});

describe("galleryIndexSchema undatedYears", () => {
  const ids = [md5Bytes("1"), md5Bytes("2"), md5Bytes("3")];
  const base = {
    years: [
      { year: 2024, count: 2 },
      { year: 2023, count: 1 },
    ],
    photoYears: { [ids[0] as string]: 2024, [ids[1] as string]: 2024, [ids[2] as string]: 2023 },
    tags: [],
    cameras: [],
    lenses: [],
    featuredTags: [],
    featuredLimit: 8,
  };

  const messages = (undatedYears: unknown): string[] => {
    const r = galleryIndexSchema.safeParse({ ...base, undatedYears });
    expect(r.success).toBe(false);
    return r.success ? [] : r.error.issues.map((i) => i.message);
  };

  it("AC-5.6: accepts an index without undatedYears as an empty list", () => {
    const r = galleryIndexSchema.safeParse(base);
    expect(r.success).toBe(true);
    expect(r.success && r.data.undatedYears).toEqual([]);
  });

  it("AC-5.6: accepts valid undatedYears", () => {
    expect(
      galleryIndexSchema.safeParse({
        ...base,
        undatedYears: [
          { year: 2024, count: 2 },
          { year: 2023, count: 1 },
        ],
      }).success,
    ).toBe(true);
  });

  it("AC-5.6: refuses a year missing from years", () => {
    expect(messages([{ year: 2020, count: 1 }])).toContain("undatedYears year 2020 is missing from years");
  });

  it("AC-5.6: refuses a count above that year's years count", () => {
    expect(messages([{ year: 2024, count: 3 }])).toContain("undatedYears count for 2024 (3) is above its years count (2)");
  });

  it("AC-5.6: refuses a count of 0", () => {
    expect(messages([{ year: 2024, count: 0 }])).toContain("undatedYears count for 2024 must be above 0");
  });

  it("AC-5.6: refuses a duplicate year", () => {
    expect(
      messages([
        { year: 2024, count: 1 },
        { year: 2024, count: 1 },
      ]),
    ).toContain("undatedYears lists year 2024 more than once");
  });

  it("AC-5.6: refuses years out of order", () => {
    expect(
      messages([
        { year: 2023, count: 1 },
        { year: 2024, count: 1 },
      ]),
    ).toContain("undatedYears must be in descending year order: 2024 follows 2023");
  });
});
