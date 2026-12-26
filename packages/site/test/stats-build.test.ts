// @vitest-environment node
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { addDays, dailyViewsDocument, statsSchema, viewCountsDocument, type DailyViews, type Stats } from "@gallery/shared";
import { writeJsonFile } from "@gallery/shared/node";
import { prepareSiteData } from "../src/build/data-step.ts";
import { makePhoto, photoId, writeDataDir } from "./fixtures.ts";

const THROUGH = "2027-01-10";
const ids = Array.from({ length: 60 }, (_, i) => photoId(`stats-${String(i)}`)).sort();
const [a = "", b = "", c = ""] = ids;
const hidden = photoId("stats-hidden");
const unknown = photoId("stats-unknown");

let dir: string;
let dataDir: string;
let statsDir: string;
beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "site-stats-"));
  dataDir = join(dir, "data");
  statsDir = dir;
  await writeDataDir(dataDir, [...ids.map((id) => makePhoto({ id })), makePhoto({ id: hidden, hidden: true })]);
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

async function build(people: Record<string, number>, daily: DailyViews): Promise<Stats> {
  await writeJsonFile(join(statsDir, "counts.json"), { through: THROUGH, people }, viewCountsDocument);
  for (const year of ["2026", "2027"]) {
    const days = Object.fromEntries(Object.entries(daily).filter(([day]) => day.startsWith(year)));
    await writeJsonFile(join(statsDir, `daily-${year}.json`), days, dailyViewsDocument);
  }
  const { files } = await prepareSiteData(dataDir, statsDir);
  return statsSchema.parse(JSON.parse(files.get("stats.json") ?? "null"));
}

describe("stats.json", () => {
  it("AC-17.5: windows of 7 and 30 days across the year's end, days without an entry as 0", async () => {
    const stats = await build(
      { [a]: 100, [b]: 90, [c]: 80 },
      {
        [addDays(THROUGH, -30)]: { [a]: 64 }, // one day too old for the month
        [addDays(THROUGH, -29)]: { [b]: 7 },
        [addDays(THROUGH, -7)]: { [c]: 5 }, // one day too old for the week
        [addDays(THROUGH, -6)]: { [a]: 2 },
        [THROUGH]: { [a]: 1, [b]: 4 },
      },
    );
    expect(stats.ranks.week).toEqual([{ id: b, people: 4 }, { id: a, people: 3 }]);
    expect(stats.ranks.month).toEqual([{ id: b, people: 11 }, { id: c, people: 5 }, { id: a, people: 3 }]);
    expect(stats.ranks.all).toEqual([{ id: a, people: 100 }, { id: b, people: 90 }, { id: c, people: 80 }]);
    expect(stats.through).toBe(THROUGH);
    expect(stats.daily).toHaveLength(30);
    expect(stats.daily[0]).toEqual({ date: "2026-12-12", people: 7 });
    expect(stats.daily[1]).toEqual({ date: "2026-12-13", people: 0 });
    expect(stats.daily.at(-1)).toEqual({ date: THROUGH, people: 5 });
    expect(Object.keys(stats.photos).sort()).toEqual([a, b, c]);
  });

  it("AC-17.5: the daily list starts with the first exported day", async () => {
    const stats = await build({ [a]: 3 }, { [addDays(THROUGH, -1)]: { [a]: 3 }, [THROUGH]: {} });
    expect(stats.daily).toEqual([{ date: "2027-01-09", people: 3 }, { date: THROUGH, people: 0 }]);
  });

  it("AC-17.5: at most 50 photos, equal counts by id, none with 0", async () => {
    const stats = await build({ ...Object.fromEntries(ids.map((id) => [id, 2])), [a]: 0 }, { [THROUGH]: {} });
    expect(stats.ranks.all.map((r) => r.id)).toEqual(ids.slice(1, 51));
    expect(stats.ranks.week).toEqual([]);
  });

  it("AC-17.5: hidden and unknown photos are in no rank, no photo record and no sum", async () => {
    const people = { [a]: 1, [hidden]: 50, [unknown]: 60 };
    const stats = await build(people, { [THROUGH]: people });
    expect(stats.ranks).toEqual({ week: [{ id: a, people: 1 }], month: [{ id: a, people: 1 }], all: [{ id: a, people: 1 }] });
    expect(Object.keys(stats.photos)).toEqual([a]);
    expect(stats.daily).toEqual([{ date: THROUGH, people: 1 }]);
  });

  it("AC-17.5: no export gives no stats.json; an invalid one fails", async () => {
    for (const none of [undefined, join(dir, "missing"), statsDir]) expect((await prepareSiteData(dataDir, none)).files.has("stats.json")).toBe(false);
    await build({ [a]: 1 }, { [THROUGH]: { [a]: 1 } });
    writeFileSync(join(statsDir, "daily-2027.json"), '{"2027-01-10":{"x":1}}\n');
    await expect(prepareSiteData(dataDir, statsDir)).rejects.toThrow(/daily-2027/);
  });
});
