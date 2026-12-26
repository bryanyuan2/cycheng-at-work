// Joins the exported view counts (branch `stats`) with the photo data into data/stats.json (FR-17).
// Node only: never import it from browser code.
import { existsSync } from "node:fs";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import {
  VIEW_COUNTS_FILE,
  addDays,
  dailyViewsDocument,
  isDailyViewsFileName,
  viewCountsDocument,
  type DailyViews,
  type Photo,
  type Stats,
  type ViewCounts,
} from "@gallery/shared";
import { readJsonFile } from "@gallery/shared/node";

const RANK_LIMIT = 50;
const WEEK_DAYS = 7;
const MONTH_DAYS = 30;

const compareIds = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** The most seen photos first, equal counts by id. */
function rank(people: ReadonlyMap<string, number>): Stats["ranks"]["all"] {
  return [...people]
    .filter(([, n]) => n > 0)
    .sort(([idA, a], [idB, b]) => b - a || compareIds(idA, idB))
    .slice(0, RANK_LIMIT)
    .map(([id, n]) => ({ id, people: n }));
}

/** The published statistics. `photos` are the public photos: anything else is left out everywhere. */
export function buildStats(photos: readonly Photo[], counts: ViewCounts, daily: DailyViews): Stats {
  const publicPhotos = new Map(photos.map((p) => [p.id, p]));
  const { through } = counts;
  const gainsOf = (day: string) => Object.entries(daily[day] ?? {}).filter(([id]) => publicPhotos.has(id));
  /** The last `n` days, oldest first. */
  const lastDays = (n: number) => Array.from({ length: n }, (_, i) => addDays(through, i - n + 1));
  const gained = (days: readonly string[]) => {
    const sum = new Map<string, number>();
    for (const day of days) for (const [id, n] of gainsOf(day)) sum.set(id, (sum.get(id) ?? 0) + n);
    return sum;
  };

  const firstDay = Object.keys(daily).sort()[0] ?? through;
  const ranks = {
    week: rank(gained(lastDays(WEEK_DAYS))),
    month: rank(gained(lastDays(MONTH_DAYS))),
    all: rank(new Map(Object.entries(counts.people).filter(([id]) => publicPhotos.has(id)))),
  };
  const shown: Stats["photos"] = {};
  for (const { id } of [...ranks.week, ...ranks.month, ...ranks.all]) {
    const photo = publicPhotos.get(id);
    if (photo) shown[id] = { title: photo.title, takenAt: photo.takenAt, dateSource: photo.dateSource, sizes: photo.sizes };
  }
  return {
    through,
    daily: lastDays(MONTH_DAYS)
      .filter((day) => day >= firstDay)
      .map((date) => ({ date, people: gainsOf(date).reduce((sum, [, n]) => sum + n, 0) })),
    ranks,
    photos: shown,
  };
}

/** The statistics of the export in `statsDir`; undefined when there is no export. Throws when a file is invalid. */
export async function readStats(statsDir: string | undefined, photos: readonly Photo[]): Promise<Stats | undefined> {
  if (statsDir === undefined || !existsSync(join(statsDir, VIEW_COUNTS_FILE))) return undefined;
  const counts = await readJsonFile(join(statsDir, VIEW_COUNTS_FILE), viewCountsDocument);
  const daily: DailyViews = {};
  for (const name of await readdir(statsDir)) {
    if (isDailyViewsFileName(name)) Object.assign(daily, await readJsonFile(join(statsDir, name), dailyViewsDocument));
  }
  return buildStats(photos, counts, daily);
}
