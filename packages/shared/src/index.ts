// Browser-safe public API of @gallery/shared: the data contract used by cli, admin and site.
// Nothing reachable from this file may import a node: builtin (see test/entry-points.test.ts).
// Node-only helpers (file I/O, ledger, MD5 hashing) live in "@gallery/shared/node".

export {
  // building blocks
  md5Schema,
  takenAtSchema,
  isoInstantSchema,
  licenseSchema,
  tagSchema,
  extSchema,
  relativePathSchema,
  originalKeySchema,
  geoSchema,
  dimensionsSchema,
  // files
  photoSchema,
  photosFileSchema,
  photosFileSchemaFor,
  ledgerEntrySchema,
  configSchema,
  aliasesSchema,
  commonTagsSchema,
  galleryIndexSchema,
  syncPhotoStateSchema,
  syncStateSchema,
  // constants
  DATE_SOURCES,
  PHOTO_SOURCES,
  LEDGER_VERSION,
  LEDGER_STATUSES,
  DEFAULT_FEATURED_LIMIT,
  SYNC_STATE_VERSION,
  COMMON_TAGS_FILE,
  UNKNOWN_YEAR,
  // types
  type YearKey,
  type DateSource,
  type PhotoSource,
  type LedgerStatus,
  type LatLng,
  type Dimensions,
  type Photo,
  type LedgerEntry,
  type Config,
  type ConfigInput,
  type Aliases,
  type CommonTags,
  type GalleryIndex,
  type NameCount,
  type SyncPhotoState,
  type SyncState,
} from "./schemas.ts";
export { LICENSES, DEFAULT_LICENSE, type License } from "./license.ts";
export { isTakenAt, isIsoInstant, deriveYear, deriveMonth, compareTakenAt } from "./time.ts";
export { normalizeTag, isNormalizedTag, resolveTag, normalizeTags, type AliasMap } from "./tags.ts";
export {
  DERIVATIVE_SIZES,
  isMd5,
  extensionOf,
  originalKey,
  downloadKey,
  derivativeKey,
  type DerivativeSize,
} from "./keys.ts";
export { SchemaValidationError, parseWith, type ValidationIssue } from "./validate.ts";
export {
  stableStringify,
  comparePhotos,
  sortPhotos,
  groupPhotosByYear,
  photosDocumentFor,
  configDocument,
  aliasesDocument,
  commonTagsDocument,
  indexDocument,
  syncStateDocument,
  photosFileName,
  yearFromPhotosFileName,
  photoYearKey,
  yearFor,
  withDerivedYear,
  compareYearKeys,
  type JsonDocument,
} from "./canonical.ts";
export { buildIndex, effectiveFeaturedTags } from "./build-index.ts";
export {
  daySchema,
  viewCountsSchema,
  dailyViewsSchema,
  statsSchema,
  VIEW_COUNTS_FILE,
  STATS_FILE,
  dailyViewsFileName,
  isDailyViewsFileName,
  addDays,
  viewCountsDocument,
  dailyViewsDocument,
  statsDocument,
  type ViewCounts,
  type DailyViews,
  type Stats,
} from "./stats.ts";
