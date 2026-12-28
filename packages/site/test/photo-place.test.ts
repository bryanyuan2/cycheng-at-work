import { describe, expect, it } from "vitest";
import { buildIndex, photoYearKey, type Photo, type YearKey } from "@gallery/shared";
import { photoPlace, sameDayPhotos } from "../src/photo/place.ts";
import { makePhoto, photoId } from "./fixtures.ts";

const shot = (key: string, takenAt: string, extra: Partial<Photo> = {}) => makePhoto({ id: photoId(key), takenAt, ...extra });
const u1 = shot("u1", "2026-11-01T09:00:00", { dateSource: "file" });
const n1 = shot("n1", "2024-08-01T09:00:00+08:00", { tags: ["cat"] });
const n2 = shot("n2", "2024-05-01T09:00:00+08:00");
const n3 = shot("n3", "2024-05-01T08:00:00+08:00", { tags: ["cat"] });
const o1 = shot("o1", "2022-02-01T09:00:00+08:00", { tags: ["cat"] });
const o2 = shot("o2", "2021-02-01T09:00:00+08:00");
const all = [u1, n1, n2, n3, o1, o2];
const index = buildIndex(all, {});

function loaded(...years: YearKey[]) {
  return { years: new Map<YearKey, readonly Photo[]>(years.map((y) => [y, all.filter((p) => photoYearKey(p) === y)])) };
}
const base = { tags: [], sort: "newest" } as const;
const wall = (extra: object = {}) => ({ ...base, tags: [], ...extra });

describe("position in the wall's result", () => {
  it("AC-8.81: opened directly it is counted in its own year, or among the undated photos", () => {
    const p = photoPlace(n2, undefined, index, loaded(2024, 2022));
    expect(p.position).toEqual({ at: 2, total: 3 });
    expect([p.prev?.id, p.next?.id]).toEqual([n1.id, n3.id]);
    expect(photoPlace(u1, undefined, index, loaded("unknown")).position).toEqual({ at: 1, total: 1 });
  });

  it("AC-8.81: with a year, a day or a tag it is counted in that result, in its sort", () => {
    expect(photoPlace(n3, wall({ year: 2024 }), index, loaded(2024)).position).toEqual({ at: 3, total: 3 });
    expect(photoPlace(n3, wall({ year: 2024, sort: "oldest" }), index, loaded(2024)).position).toEqual({ at: 1, total: 3 });
    expect(photoPlace(n3, wall({ year: 2024, date: "2024-05-01" }), index, loaded(2024)).position).toEqual({ at: 2, total: 2 });
    expect(photoPlace(n3, wall({ year: 2024, tags: ["cat"] }), index, loaded(2024)).position).toEqual({ at: 2, total: 2 });
  });

  it("AC-8.81: a photo outside the wall's result is counted in its own year", () => {
    const p = photoPlace(n2, wall({ year: 2024, tags: ["cat"], sort: "oldest" }), index, loaded(2024));
    expect(p.position).toEqual({ at: 2, total: 3 });
    expect([p.prev?.id, p.next?.id]).toEqual([n3.id, n1.id]);
  });

  it("AC-8.81: with all years the total is index.json's, and the end of the loaded run asks for the next file", () => {
    const some = loaded(2024);
    expect(photoPlace(n1, wall({ allYears: true }), index, some)).toMatchObject({ position: { at: 1, total: 6 }, missing: [] });
    expect(photoPlace(n3, wall({ allYears: true }), index, some)).toMatchObject({ position: { at: 3, total: 6 }, next: undefined, missing: [2022] });
    // Undated photos end the order (AC-8.64): after the last dated photo comes photos-unknown.json.
    expect(photoPlace(o2, wall({ allYears: true }), index, loaded(2024, 2022, 2021))).toMatchObject({ position: { at: 5, total: 6 }, next: undefined, missing: ["unknown"] });
    const full = loaded(2024, 2022, 2021, "unknown");
    expect(photoPlace(o2, wall({ allYears: true }), index, full)).toMatchObject({ position: { at: 5, total: 6 }, next: { id: u1.id }, missing: [] });
    expect(photoPlace(u1, wall({ allYears: true }), index, full)).toMatchObject({ position: { at: 6, total: 6 }, next: undefined, missing: [] });
  });

  it("AC-8.81: no position when a needed file is missing, but the known neighbours stay", () => {
    const gap = photoPlace(n2, wall({ allYears: true, sort: "oldest" }), index, loaded(2024));
    expect(gap).toMatchObject({ position: undefined, missing: [] });
    expect([gap.prev?.id, gap.next?.id]).toEqual([n3.id, n1.id]);
    for (const f of [wall({ allYears: true, tags: ["cat"] }), wall({ allYears: true, sort: "added" })]) {
      expect(photoPlace(n1, f, index, loaded(2024)).position).toBeUndefined();
    }
  });
});

describe("next photo beyond the loaded files", () => {
  it("AC-8.81: after a reload with all years, the last photo of its year asks for the year after it", () => {
    expect(photoPlace(o1, wall({ allYears: true }), index, loaded(2022))).toMatchObject({ next: undefined, position: undefined, missing: [2021] });
    expect(photoPlace(o1, wall({ allYears: true }), index, loaded(2022, 2021))).toMatchObject({ next: { id: o2.id }, missing: [] });
    expect(photoPlace(o2, wall({ allYears: true }), index, loaded(2021)).missing).toEqual(["unknown"]);
    expect(photoPlace(u1, wall({ allYears: true }), index, loaded("unknown")).missing).toEqual([]);
  });

  it("AC-8.81: with a tag or recently added over all years it asks for every missing file", () => {
    expect(photoPlace(n3, wall({ allYears: true, tags: ["cat"] }), index, loaded(2024)).missing).toEqual([2022, 2021, "unknown"]);
    expect(photoPlace(n1, wall({ allYears: true, tags: ["cat"] }), index, loaded(2024)).missing).toEqual([]);
  });
});

describe("photos of the same day", () => {
  it("AC-8.83: dated public photos of that local day, following the sort's direction", () => {
    const hidden = shot("h", "2024-05-01T07:00:00+08:00", { hidden: true });
    const years = { years: new Map<YearKey, readonly Photo[]>([[2024, [n1, n2, n3, hidden]]]) };
    expect(sameDayPhotos(n2, "newest", years).map((p) => p.id)).toEqual([n2.id, n3.id]);
    expect(sameDayPhotos(n2, "added", years).map((p) => p.id)).toEqual([n2.id, n3.id]);
    expect(sameDayPhotos(n2, "oldest", years).map((p) => p.id)).toEqual([n3.id, n2.id]);
    expect(sameDayPhotos(n1, "newest", years).map((p) => p.id)).toEqual([n1.id]);
    expect(sameDayPhotos(u1, "newest", loaded("unknown"))).toEqual([]);
  });
});
