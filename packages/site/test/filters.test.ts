import { describe, expect, it } from "vitest";
import type { Photo } from "@gallery/shared";
import { applyFilters, clearFilters, defaultYear, hasActiveFilters, isCalendarDay, parseFilters, resolveYear, serializeFilters, urlFilters, type Filters } from "../src/gallery/filters.ts";
import { loadPlan } from "../src/gallery/loading.ts";
import { indexOf, makePhoto, photoId, syntheticPhotos } from "./fixtures.ts";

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

  it("AC-8.15: one tag keeps only photos with it; a URL with several tags keeps only the first alphabetically", () => {
    const photos = syntheticPhotos(400, 5);
    const one = applyFilters(photos, { tags: ["cat"], sort: "newest" });
    expect(one.length).toBe(photos.filter((p) => p.tags.includes("cat")).length);
    expect(one.every((p) => p.tags.includes("cat"))).toBe(true);
    expect(parseFilters("?tag=street&tag=cat&tag=台北").tags).toEqual(["cat"]);
    expect(parseFilters("?tag=street").tags).toEqual(["street"]);
    const f = parseFilters("?tag=street&tag=cat");
    expect(applyFilters(photos, f).map((p) => p.id)).toEqual(one.map((p) => p.id));
    expect(serializeFilters(f).getAll("tag")).toEqual(["cat"]);
  });

  it("AC-14.10: a license parameter is ignored and dropped on the next serialize", () => {
    expect(parseFilters("?license=by&sort=oldest")).toEqual({ tags: [], sort: "oldest" });
    const photos = syntheticPhotos(300, 9);
    const base = applyFilters(photos, parseFilters("?sort=newest")).map((p) => p.id);
    expect(applyFilters(photos, parseFilters("?sort=newest&license=CC-BY-4.0")).map((p) => p.id)).toEqual(base);
    expect(serializeFilters({ tags: [], sort: "oldest" }, new URLSearchParams("license=by&lang=en")).toString()).toBe("lang=en&sort=oldest");
  });

  it("AC-8.3: the filter state {tags, sort, year} round-trips through the URL", () => {
    const f: Filters = { tags: ["台北"], sort: "oldest", year: 2021 };
    const params = serializeFilters(f, new URLSearchParams("lang=en"));
    expect(params.get("lang")).toBe("en");
    expect(parseFilters(`?${params.toString()}`)).toEqual(f);
    expect(parseFilters("")).toEqual({ tags: [], sort: "newest" });
    expect(parseFilters(`?${serializeFilters({ tags: [], sort: "added" }).toString()}`)).toEqual({ tags: [], sort: "added" });
    expect(clearFilters(f)).toEqual({ tags: [], sort: "oldest" });
  });

  it("AC-8.32: camera and lens parameters are ignored and dropped on the next serialize", () => {
    const photos = syntheticPhotos(800, 11);
    const f = parseFilters("?tag=cat&sort=oldest&year=2022&camera=Fujifilm+X-T5&lens=XF35mmF1.4+R");
    expect(f).toEqual({ tags: ["cat"], sort: "oldest", year: 2022 });
    const expected = photos.filter((p) => p.tags.includes("cat") && p.year === 2022);
    expect(applyFilters(photos, f).map((p) => p.id).sort()).toEqual(expected.map((p) => p.id).sort());
    const out = serializeFilters(f, new URLSearchParams("camera=Fujifilm+X-T5&lens=x&license=by&lang=en"));
    expect(out.toString()).toBe("lang=en&tag=cat&sort=oldest&year=2022");
  });
});

describe("day filter (W4.8)", () => {
  it("AC-8.58: date accepts only a real YYYY-MM-DD day, checked by a UTC round trip", () => {
    for (const ok of ["2016-07-06", "2024-02-29", "2025-12-31", "2025-01-01"]) expect(isCalendarDay(ok)).toBe(true);
    for (const bad of ["2025-02-30", "2025-02-29", "2025-13-01", "2025-00-10", "2025-04-31", "2025-1-01", "20250101", "2025-01-01T00:00", "x", ""]) {
      expect(isCalendarDay(bad)).toBe(false);
      expect(parseFilters(`date=${bad}`).date).toBeUndefined();
    }
    expect(parseFilters("year=2024&date=2025-02-30")).toEqual({ tags: [], sort: "newest", year: 2024 });
  });

  it("AC-8.58: a valid date replaces a missing, different or unknown year with its own year", () => {
    expect(parseFilters("date=2016-07-06")).toEqual({ tags: [], sort: "newest", year: 2016, date: "2016-07-06" });
    expect(parseFilters("year=2020&date=2016-07-06").year).toBe(2016);
    expect(parseFilters("year=unknown&date=2016-07-06")).toEqual({ tags: [], sort: "newest", year: 2016, date: "2016-07-06" });
    expect(serializeFilters(parseFilters("year=unknown&date=2016-07-06")).toString()).toBe("year=2016&date=2016-07-06");
  });

  it("AC-8.58: date is written after year, keeps tags and sort, and round-trips through the URL", () => {
    const f: Filters = { tags: ["cat"], sort: "oldest", year: 2016, date: "2016-07-06" };
    const out = serializeFilters(f, new URLSearchParams("lang=en&date=2001-01-01"));
    expect(out.toString()).toBe("lang=en&tag=cat&sort=oldest&year=2016&date=2016-07-06");
    expect(parseFilters(out)).toEqual(f);
    expect(hasActiveFilters({ tags: [], sort: "added", year: 2016, date: "2016-07-06" })).toBe(true);
    expect(clearFilters(f)).toEqual({ tags: [], sort: "oldest" });
  });

  it("AC-8.58: the day filter keeps only dated public photos taken that day, combined with tags; it loads only its year", () => {
    const p = (key: string, takenAt: string, extra: Partial<Photo> = {}) => makePhoto({ id: photoId(key), takenAt, ...extra });
    const photos = [
      p("a", "2016-07-06T08:00:00+08:00", { tags: ["cat"] }),
      p("b", "2016-07-06T23:59:00-05:00"),
      p("c", "2016-07-06T12:00:00", { dateSource: "manual", tags: ["cat"] }),
      p("file", "2016-07-06T09:00:00", { dateSource: "file", tags: ["cat"] }),
      p("other-day", "2016-07-07T00:00:00+08:00"),
      p("other-year", "2017-07-06T10:00:00+08:00"),
    ];
    const f = parseFilters("date=2016-07-06");
    expect(applyFilters(photos, f).map((x) => x.id).sort()).toEqual([photoId("a"), photoId("b"), photoId("c")].sort());
    expect(applyFilters(photos, { ...f, tags: ["cat"] }).map((x) => x.id).sort()).toEqual([photoId("a"), photoId("c")].sort());
    expect(loadPlan(indexOf(photos), f)).toEqual({ mode: "all", years: [2016] });
    expect(loadPlan(indexOf(photos), { tags: [], sort: "added", date: "2017-07-06" })).toEqual({ mode: "all", years: [2017] });
  });
});

describe("default year (unit)", () => {
  const dated = (y: number) => makePhoto({ id: photoId(`d-${String(y)}`), takenAt: `${String(y)}-05-01T10:00:00+08:00` });
  const undated = makePhoto({ id: photoId("u"), takenAt: "2026-01-01T10:00:00", dateSource: "file" });
  const at = (iso: string) => new Date(iso);

  it("AC-8.68: the default year is the current local year with dated photos, else the newest, else none", () => {
    const index = indexOf([dated(2024), dated(2026), undated]);
    expect(defaultYear(index, at("2026-12-25T12:00:00"))).toBe(2026);
    expect(defaultYear(index, at("2027-01-01T00:30:00"))).toBe(2026);
    expect(defaultYear(indexOf([dated(2024), dated(2022)]), at("2026-03-01T12:00:00"))).toBe(2024);
    expect(defaultYear(indexOf([undated]), at("2026-03-01T12:00:00"))).toBeUndefined();
  });

  it("AC-8.68: year=all parses and serializes; a valid date wins over it; resolveYear fills the default only without year", () => {
    const all = parseFilters("year=all&tag=cat");
    expect(all).toEqual({ tags: ["cat"], sort: "newest", allYears: true });
    expect(serializeFilters(all).toString()).toBe("tag=cat&year=all");
    expect(parseFilters("year=all&date=2025-03-04")).toEqual({ tags: [], sort: "newest", year: 2025, date: "2025-03-04" });
    expect(resolveYear(parseFilters(""), 2026)).toEqual({ tags: [], sort: "newest", year: 2026 });
    expect(resolveYear(parseFilters(""), undefined)).toEqual({ tags: [], sort: "newest" });
    expect(resolveYear(all, 2026)).toEqual(all);
    expect(resolveYear(parseFilters("year=2024"), 2026).year).toBe(2024);
    expect(hasActiveFilters(parseFilters("year=all"))).toBe(false);
  });

  it("AC-8.68: urlFilters leaves the default year out and writes year=all for no year; clearFilters leads to year=all", () => {
    expect(serializeFilters(urlFilters({ tags: ["cat"], sort: "oldest", year: 2026 }, 2026)).toString()).toBe("tag=cat&sort=oldest");
    expect(serializeFilters(urlFilters({ tags: [], sort: "newest", year: 2024 }, 2026)).toString()).toBe("year=2024");
    expect(serializeFilters(urlFilters({ tags: [], sort: "newest" }, 2026)).toString()).toBe("year=all");
    expect(serializeFilters(urlFilters({ tags: [], sort: "newest" }, undefined)).toString()).toBe("");
    expect(serializeFilters(urlFilters({ tags: [], sort: "newest", year: 2026, date: "2026-02-01" }, 2026)).toString()).toBe("year=2026&date=2026-02-01");
    expect(serializeFilters(urlFilters(clearFilters({ tags: ["cat"], sort: "added", year: 2024 }), 2026)).toString()).toBe("sort=added&year=all");
  });
});
