import { describe, expect, it } from "vitest";
import type { Photo } from "@gallery/shared";
import { applyFilters, clearFilters, parseFilters, serializeFilters, type Filters } from "../src/gallery/filters.ts";
import { makePhoto, photoId, syntheticPhotos } from "./fixtures.ts";

describe("filter and sort", () => {
  it("AC-8.2: filter plus sort over 5000 synthetic photos stays under 50 ms at p95 over 20 changes", () => {
    const photos = syntheticPhotos(5000, 3);
    const changes: Filters[] = [];
    const tags = ["cat", "street", "sunset", "台北", "family"];
    for (let i = 0; i < 20; i++) {
      changes.push({
        tags: i % 4 === 0 ? [] : [tags[i % tags.length] ?? "cat", ...(i % 3 === 0 ? ["night"] : [])],
        sort: (["newest", "oldest", "added"] as const)[i % 3] ?? "newest",
        ...(i % 5 === 0 ? { year: 2021 } : {}),
      });
    }
    applyFilters(photos, changes[0] ?? { tags: [], sort: "newest" }); // warm up
    const times = changes.map((f) => {
      const t0 = performance.now();
      applyFilters(photos, f);
      return performance.now() - t0;
    });
    times.sort((a, b) => a - b);
    const p95 = times[Math.ceil(times.length * 0.95) - 1] ?? Infinity;
    expect(p95).toBeLessThan(50);
  });

  it("AC-8.31: recently added orders by uploadedAt newest first, then takenAt newest first, then id", () => {
    const a = makePhoto({ id: photoId("a"), uploadedAt: "2026-03-01T00:00:00.000Z", takenAt: "2020-01-01T00:00:00" });
    const b = makePhoto({ id: photoId("b"), uploadedAt: "2026-05-01T00:00:00.000Z", takenAt: "2019-01-01T00:00:00" });
    const c = makePhoto({ id: photoId("c"), uploadedAt: "2026-03-01T00:00:00.000Z", takenAt: "2021-06-01T00:00:00" });
    const [x, y] = [photoId("x"), photoId("y")].sort();
    const d1 = makePhoto({ id: y ?? "", uploadedAt: "2026-03-01T00:00:00.000Z", takenAt: "2021-06-01T00:00:00" });
    const d2 = makePhoto({ id: x ?? "", uploadedAt: "2026-03-01T00:00:00.000Z", takenAt: "2021-06-01T00:00:00" });
    const sorted = applyFilters([a, b, c, d1, d2], { tags: [], sort: "added" }).map((p) => p.id);
    const tied = [c.id, d1.id, d2.id].sort();
    expect(sorted).toEqual([b.id, ...tied, a.id]);
  });

  it("AC-8.31: a record with a missing or invalid uploadedAt sorts last and does not throw", () => {
    const good = makePhoto({ id: photoId("good"), uploadedAt: "2020-01-01T00:00:00.000Z" });
    // Built without the schema, as the AC asks.
    const missing = { ...makePhoto({ id: photoId("missing") }), uploadedAt: undefined } as unknown as Photo;
    const invalid = makePhoto({ id: photoId("invalid"), uploadedAt: "not a date" });
    let sorted: string[] = [];
    expect(() => {
      sorted = applyFilters([missing, invalid, good], { tags: [], sort: "added" }).map((p) => p.id);
    }).not.toThrow();
    expect(sorted[0]).toBe(good.id);
    expect(sorted.slice(1).sort()).toEqual([missing.id, invalid.id].sort());
  });

  it("AC-8.15: one tag keeps only photos with it; two tags keep only photos with both", () => {
    const photos = syntheticPhotos(400, 5);
    const one = applyFilters(photos, { tags: ["cat"], sort: "newest" });
    expect(one.length).toBe(photos.filter((p) => p.tags.includes("cat")).length);
    expect(one.every((p) => p.tags.includes("cat"))).toBe(true);
    const two = applyFilters(photos, { tags: ["cat", "street"], sort: "newest" });
    expect(two.length).toBeGreaterThan(0);
    expect(two.every((p) => p.tags.includes("cat") && p.tags.includes("street"))).toBe(true);
    expect(two.length).toBe(photos.filter((p) => p.tags.includes("cat") && p.tags.includes("street")).length);
  });

  it("AC-14.10: filtering by license keeps exactly the photos with that license", () => {
    const photos = syntheticPhotos(300, 9);
    for (const license of ["by", "by-nc-sa", "arr"] as const) {
      const result = applyFilters(photos, { tags: [], sort: "newest", license });
      expect(result.length).toBe(photos.filter((p) => p.license === license).length);
      expect(result.every((p) => p.license === license)).toBe(true);
    }
  });

  it("AC-8.3: the filter state {tags, sort, year, camera, lens} round-trips through the URL", () => {
    const f: Filters = { tags: ["台北", "cat"], sort: "oldest", year: 2021, camera: "Sony ILCE-7M4", lens: "FE 24-70mm F2.8 GM II", license: "by" };
    const params = serializeFilters(f, new URLSearchParams("lang=en"));
    expect(params.get("lang")).toBe("en");
    expect(parseFilters(`?${params.toString()}`)).toEqual({ ...f, tags: ["cat", "台北"] });
    expect(parseFilters("")).toEqual({ tags: [], sort: "newest" });
    expect(clearFilters(f)).toEqual({ tags: [], sort: "oldest" });
  });

  it("AC-8.32: year, camera and lens combine with tag filters", () => {
    const photos = syntheticPhotos(800, 11);
    const f: Filters = { tags: ["cat"], sort: "newest", year: 2022, camera: "Fujifilm X-T5" };
    const result = applyFilters(photos, f);
    const expected = photos.filter((p) => p.tags.includes("cat") && p.year === 2022 && p.exif.camera === "Fujifilm X-T5");
    expect(result.map((p) => p.id).sort()).toEqual(expected.map((p) => p.id).sort());
    const withLens = applyFilters(photos, { ...f, lens: "XF35mmF1.4 R" });
    expect(withLens.every((p) => p.exif.lens === "XF35mmF1.4 R")).toBe(true);
  });
});
