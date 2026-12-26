// The files of the statistics page (FR-17): the daily export on the branch `stats` and the
// published data/stats.json. A module of its own, so only code that uses it carries it.

import { z } from "zod";
import type { JsonDocument } from "./canonical.ts";
import { DATE_SOURCES, dimensionsSchema, md5Schema, takenAtSchema } from "./schemas.ts";

const isDay = (s: string) => {
  const date = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === s;
};

/** A calendar day `YYYY-MM-DD`. */
export const daySchema = z.string().refine(isDay, "must be a day YYYY-MM-DD");

const countSchema = z.number().int().nonnegative();
const gainSchema = z.number().int().positive();

/** `counts.json`: the people who have seen each photo, up to and including the day `through`. */
export const viewCountsSchema = z.strictObject({ through: daySchema, people: z.record(md5Schema, countSchema) });

/** `daily-YYYY.json`: day -> photo id -> people gained that day; a day without gains is an empty object. */
export const dailyViewsSchema = z.record(daySchema, z.record(md5Schema, gainSchema));

const rankSchema = z.array(z.strictObject({ id: md5Schema, people: gainSchema }));

/** `data/stats.json`, written by the site build for the statistics page. */
export const statsSchema = z
  .strictObject({
    through: daySchema,
    /** Oldest day first. */
    daily: z.array(z.strictObject({ date: daySchema, people: countSchema })),
    ranks: z.strictObject({ week: rankSchema, month: rankSchema, all: rankSchema }),
    photos: z.record(
      md5Schema,
      z.strictObject({
        title: z.string(),
        takenAt: takenAtSchema,
        dateSource: z.enum(DATE_SOURCES),
        sizes: z.strictObject({ thumb: dimensionsSchema, medium: dimensionsSchema, large: dimensionsSchema }),
      }),
    ),
  })
  .refine((s) => Object.values(s.ranks).every((rank) => rank.every(({ id }) => Object.hasOwn(s.photos, id))), "every ranked id must be in photos");

export type ViewCounts = z.infer<typeof viewCountsSchema>;
export type DailyViews = z.infer<typeof dailyViewsSchema>;
export type Stats = z.infer<typeof statsSchema>;

export const VIEW_COUNTS_FILE = "counts.json";
export const STATS_FILE = "stats.json";

/** File name of one year's daily gains, for the year of `day`: daily-2027.json. */
export function dailyViewsFileName(day: string): string {
  return `daily-${day.slice(0, 4)}.json`;
}

/** Whether a file name is one of daily-YYYY.json. */
export function isDailyViewsFileName(fileName: string): boolean {
  return /^daily-\d{4}\.json$/.test(fileName);
}

/** The day `n` days after `day` (before it when negative). */
export function addDays(day: string, n: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + n);
  return date.toISOString().slice(0, 10);
}

export const viewCountsDocument: JsonDocument<typeof viewCountsSchema> = { schema: viewCountsSchema, canonicalize: (v) => v };
export const dailyViewsDocument: JsonDocument<typeof dailyViewsSchema> = { schema: dailyViewsSchema, canonicalize: (v) => v };
/** The order of `daily` and of each rank is meaningful. */
export const statsDocument: JsonDocument<typeof statsSchema> = { schema: statsSchema, canonicalize: (v) => v };
