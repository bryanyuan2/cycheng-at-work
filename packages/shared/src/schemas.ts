// zod schemas for every JSON file under data/. These are the shared data contract.

import { z } from "zod";
import { LICENSES, DEFAULT_LICENSE } from "./license.ts";
import { MD5_RE, ORIGINAL_KEY_RE } from "./keys.ts";
import { deriveYear, isIsoInstant, isTakenAt } from "./time.ts";
import { isNormalizedTag } from "./tags.ts";

// ---------- building blocks ----------

export const md5Schema = z.string().regex(MD5_RE, "must be a 32-character lower-case hex MD5");

/** Local date-time `YYYY-MM-DDTHH:MM:SS[.fff]`, optionally followed by `Z` or `±HH:MM`. */
export const takenAtSchema = z
  .string()
  .refine(isTakenAt, "must be an ISO date-time YYYY-MM-DDTHH:MM:SS[.fff][Z|±HH:MM]");

/** ISO date-time that always carries an offset. */
export const isoInstantSchema = z
  .string()
  .refine(isIsoInstant, "must be an ISO date-time with an offset, e.g. 2024-01-02T03:04:05Z");

export const licenseSchema = z.enum(LICENSES);

/** A non-empty, normalized tag (see normalizeTag). */
export const tagSchema = z.string().refine(isNormalizedTag, "must be a non-empty normalized tag (see normalizeTag)");

const uniqueTags = z.array(tagSchema).refine((a) => new Set(a).size === a.length, "must not contain duplicate tags");

/** Lower-case file extension without the dot. */
export const extSchema = z.string().regex(/^[a-z0-9]+$/, "must be a lower-case extension without the dot");

const fileNameSchema = z
  .string()
  .min(1)
  .refine((s) => !/[/\\]/.test(s), "must be a bare file name without directories");

/** File name or relative POSIX path; never absolute, never escaping with "..". */
export const relativePathSchema = z
  .string()
  .min(1)
  .refine(
    (s) => !s.startsWith("/") && !s.includes("\\") && !/^[A-Za-z]:/.test(s) && !s.startsWith("~") && !s.split("/").includes(".."),
    "must be a file name or relative path (no absolute path, backslash, '~' or '..')",
  );

export const originalKeySchema = z.string().regex(ORIGINAL_KEY_RE, "must match originals/YYYY/MM/<md5>.<ext>");

const positiveInt = z.number().int().positive();
const nonNegativeInt = z.number().int().nonnegative();

const roundedTo3 = (v: number) => Math.round(v * 1000) / 1000 === v;

/** Coordinates rounded to 3 decimal places (about 100 m; FR-4 AC-4.6, NFR). Used for geo and geoOverride. */
export const geoSchema = z.strictObject({
  lat: z.number().min(-90).max(90).refine(roundedTo3, "must be rounded to 3 decimal places"),
  lng: z.number().min(-180).max(180).refine(roundedTo3, "must be rounded to 3 decimal places"),
});

export const dimensionsSchema = z.strictObject({ width: positiveInt, height: positiveInt });

// ---------- photo record (photos-YYYY.json) ----------

export const DATE_SOURCES = ["exif", "file", "manual"] as const;
export const PHOTO_SOURCES = ["direct", "heic-convert", "raw-preview"] as const;

export const photoSchema = z
  .strictObject({
    id: md5Schema,
    takenAt: takenAtSchema,
    year: z.number().int(),
    dateSource: z.enum(DATE_SOURCES),
    width: positiveInt,
    height: positiveInt,
    exif: z.strictObject({
      camera: z.string().min(1).optional(),
      lens: z.string().min(1).optional(),
      /** Focal length in mm, rounded to 1 decimal (FR-4). */
      focalLength: z.number().positive().optional(),
      /** 35 mm equivalent focal length in mm. */
      focalLength35: positiveInt.optional(),
      /** Aperture f-number, rounded to 1 decimal. */
      fNumber: z.number().positive().optional(),
      /** Shutter speed in seconds. */
      exposureTime: z.number().positive().optional(),
      iso: positiveInt.optional(),
      /** Exposure compensation in EV, rounded to 2 decimals; may be 0 or negative. */
      exposureBias: z.number().optional(),
    }),
    geo: geoSchema.optional(),
    geoOverride: geoSchema.optional(),
    original: z.strictObject({
      name: fileNameSchema,
      ext: extSchema,
      mime: z.string().regex(/^[a-z]+\/[a-z0-9.+-]+$/i, "must be a MIME type"),
      bytes: nonNegativeInt,
      key: originalKeySchema,
    }),
    companion: z
      .strictObject({
        /** MD5 of the companion file itself, so a renamed copy is still recognized (FR-3). */
        md5: md5Schema,
        name: fileNameSchema,
        ext: extSchema,
        bytes: nonNegativeInt,
        key: originalKeySchema,
      })
      .optional(),
    source: z.enum(PHOTO_SOURCES),
    sizes: z.strictObject({ thumb: dimensionsSchema, medium: dimensionsSchema, large: dimensionsSchema }),
    title: z.string(),
    description: z.string(),
    tags: uniqueTags,
    hidden: z.boolean(),
    uploadedAt: isoInstantSchema,
    downloadable: z.boolean(),
    license: licenseSchema,
  })
  .superRefine((p, ctx) => {
    if (isTakenAt(p.takenAt) && p.year !== deriveYear(p.takenAt)) {
      ctx.addIssue({ code: "custom", path: ["year"], message: `must equal the local year of takenAt (${deriveYear(p.takenAt)})` });
    }
    const checkKey = (key: string, ext: string, path: (string | number)[]) => {
      const m = ORIGINAL_KEY_RE.exec(key);
      if (m && (m[3] !== p.id || m[4] !== ext)) {
        ctx.addIssue({ code: "custom", path, message: `must end with /${p.id}.${ext}` });
      }
    };
    checkKey(p.original.key, p.original.ext, ["original", "key"]);
    if (p.companion) {
      checkKey(p.companion.key, p.companion.ext, ["companion", "key"]);
      if (p.companion.md5 === p.id) {
        ctx.addIssue({ code: "custom", path: ["companion", "md5"], message: "must differ from the photo id" });
      }
      if (p.companion.ext === p.original.ext) {
        ctx.addIssue({ code: "custom", path: ["companion", "ext"], message: "must differ from original.ext" });
      }
    }
  });

/** Content of one photos-YYYY.json: an array of photos with unique ids, all from the same year. */
export const photosFileSchema = z.array(photoSchema).superRefine((photos, ctx) => {
  const seen = new Set<string>();
  const first = photos[0];
  photos.forEach((p, i) => {
    if (seen.has(p.id)) ctx.addIssue({ code: "custom", path: [i, "id"], message: `duplicate photo id ${p.id}` });
    seen.add(p.id);
    if (first && p.year !== first.year) {
      ctx.addIssue({ code: "custom", path: [i, "year"], message: `all photos in one file must share year ${first.year}` });
    }
  });
});

/** Schema for photos-<year>.json that also checks every record belongs to that year. */
export function photosFileSchemaFor(year: number) {
  return photosFileSchema.superRefine((photos, ctx) => {
    photos.forEach((p, i) => {
      if (p.year !== year) ctx.addIssue({ code: "custom", path: [i, "year"], message: `must be ${year} in photos-${year}.json` });
    });
  });
}

// ---------- ledger.jsonl line ----------

export const LEDGER_VERSION = 1;
export const LEDGER_STATUSES = ["done", "failed", "ignored"] as const;

/**
 * One ledger line. `key` is the S3 original the file belongs to; for a RAW+JPEG companion the
 * key holds the photo id, so it may differ from the entry's own md5.
 */
export const ledgerEntrySchema = z.strictObject({
  md5: md5Schema,
  file: relativePathSchema,
  bytes: nonNegativeInt,
  key: originalKeySchema,
  status: z.enum(LEDGER_STATUSES),
  at: isoInstantSchema,
  v: z.literal(LEDGER_VERSION),
  error: z.string().optional(),
});

// ---------- config.json ----------

export const DEFAULT_FEATURED_LIMIT = 8;

export const configSchema = z.strictObject({
  featuredTags: uniqueTags.default([]),
  featuredLimit: nonNegativeInt.default(DEFAULT_FEATURED_LIMIT),
  defaultLicense: licenseSchema.default(DEFAULT_LICENSE),
  creatorName: z.string().min(1).optional(),
  creatorUrl: z.url({ protocol: /^https?$/ }).optional(),
});

// ---------- aliases.json ----------

/**
 * Canonical tag -> aliases. Every alias maps to exactly one canonical tag,
 * no alias is itself a canonical tag, and no alias equals its own key.
 */
export const aliasesSchema = z.record(tagSchema, z.array(tagSchema)).superRefine((map, ctx) => {
  const owner = new Map<string, string>();
  for (const [canonical, aliases] of Object.entries(map)) {
    aliases.forEach((alias, i) => {
      if (alias === canonical) {
        ctx.addIssue({ code: "custom", path: [canonical, i], message: "alias must differ from its canonical tag" });
      } else if (Object.hasOwn(map, alias)) {
        ctx.addIssue({ code: "custom", path: [canonical, i], message: `alias "${alias}" is also a canonical tag` });
      } else if (owner.has(alias) && owner.get(alias) !== canonical) {
        ctx.addIssue({ code: "custom", path: [canonical, i], message: `alias "${alias}" is already listed under "${owner.get(alias)}"` });
      }
      owner.set(alias, canonical);
    });
  }
});

// ---------- common-tags.json ----------

/** File name of the owner's common tags list under data/. */
export const COMMON_TAGS_FILE = "common-tags.json";

/**
 * The owner's common tags: canonical, normalized tags without duplicates.
 * Same rules as the unique-tags arrays above; the messages name the offending tag.
 */
export const commonTagsSchema = z
  .array(
    z.string().refine(isNormalizedTag, {
      error: (iss) => `tag ${JSON.stringify(iss.input)} must be a non-empty normalized tag (see normalizeTag)`,
    }),
  )
  .superRefine((tags, ctx) => {
    const seen = new Set<string>();
    tags.forEach((tag, i) => {
      if (seen.has(tag)) ctx.addIssue({ code: "custom", path: [i], message: `must not contain duplicate tag ${JSON.stringify(tag)}` });
      seen.add(tag);
    });
  });

// ---------- index.json ----------

const countSchema = z.strictObject({ name: z.string().min(1), count: positiveInt });

export const galleryIndexSchema = z
  .strictObject({
    years: z.array(z.strictObject({ year: z.number().int(), count: positiveInt })),
    photoYears: z.record(md5Schema, z.number().int()),
    /** Public photos per year whose dateSource is "file" (no EXIF date); years descending, counts above 0 (W4.6). */
    undatedYears: z.array(z.strictObject({ year: z.number().int(), count: z.number().int() })).default([]),
    tags: z.array(countSchema),
    cameras: z.array(countSchema),
    lenses: z.array(countSchema),
    featuredTags: uniqueTags,
    featuredLimit: nonNegativeInt,
  })
  .superRefine((idx, ctx) => {
    const expected = new Map<number, number>();
    for (const y of Object.values(idx.photoYears)) expected.set(y, (expected.get(y) ?? 0) + 1);
    const listed = new Map(idx.years.map((y) => [y.year, y.count]));
    const same = expected.size === listed.size && [...expected].every(([y, c]) => listed.get(y) === c);
    if (!same) ctx.addIssue({ code: "custom", path: ["years"], message: "year counts must match photoYears" });

    const seenUndated = new Set<number>();
    idx.undatedYears.forEach((u, i) => {
      const at = (field: string) => ["undatedYears", i, field];
      if (u.count <= 0) {
        ctx.addIssue({ code: "custom", path: at("count"), message: `undatedYears count for ${String(u.year)} must be above 0` });
      }
      if (seenUndated.has(u.year)) {
        ctx.addIssue({ code: "custom", path: at("year"), message: `undatedYears lists year ${String(u.year)} more than once` });
      }
      seenUndated.add(u.year);
      const prev = idx.undatedYears[i - 1];
      if (prev !== undefined && prev.year < u.year) {
        ctx.addIssue({
          code: "custom",
          path: at("year"),
          message: `undatedYears must be in descending year order: ${String(u.year)} follows ${String(prev.year)}`,
        });
      }
      const total = listed.get(u.year);
      if (total === undefined) {
        ctx.addIssue({ code: "custom", path: at("year"), message: `undatedYears year ${String(u.year)} is missing from years` });
      } else if (u.count > total) {
        ctx.addIssue({
          code: "custom",
          path: at("count"),
          message: `undatedYears count for ${String(u.year)} (${String(u.count)}) is above its years count (${String(total)})`,
        });
      }
    });
  });

// ---------- .sync-state.json ----------

export const SYNC_STATE_VERSION = 1;

export const syncPhotoStateSchema = z.strictObject({
  downloadable: z.boolean(),
  hidden: z.boolean(),
  ignored: z.boolean(),
});

export const syncStateSchema = z.strictObject({
  v: z.literal(SYNC_STATE_VERSION),
  photos: z.record(md5Schema, syncPhotoStateSchema),
});

// ---------- types ----------

export type DateSource = (typeof DATE_SOURCES)[number];
export type PhotoSource = (typeof PHOTO_SOURCES)[number];
export type LedgerStatus = (typeof LEDGER_STATUSES)[number];
export type LatLng = z.infer<typeof geoSchema>;
export type Dimensions = z.infer<typeof dimensionsSchema>;
export type Photo = z.infer<typeof photoSchema>;
export type LedgerEntry = z.infer<typeof ledgerEntrySchema>;
/** Parsed config with defaults applied. */
export type Config = z.output<typeof configSchema>;
/** Config as written by hand; fields with defaults may be omitted. */
export type ConfigInput = z.input<typeof configSchema>;
export type Aliases = z.infer<typeof aliasesSchema>;
export type CommonTags = z.infer<typeof commonTagsSchema>;
export type GalleryIndex = z.infer<typeof galleryIndexSchema>;
export type NameCount = z.infer<typeof countSchema>;
export type SyncPhotoState = z.infer<typeof syncPhotoStateSchema>;
export type SyncState = z.infer<typeof syncStateSchema>;
