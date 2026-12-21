// Public API of @gallery/shared: the data contract used by cli, admin and site.

export * from "./schemas.ts";
export { LICENSES, DEFAULT_LICENSE, type License } from "./license.ts";
export {
  parseDateTime,
  isTakenAt,
  isIsoInstant,
  deriveYear,
  deriveMonth,
  localTimeKey,
  compareTakenAt,
  type DateTimeParts,
} from "./time.ts";
export {
  normalizeTag,
  isNormalizedTag,
  buildAliasLookup,
  resolveTag,
  normalizeTags,
  compareStrings,
  type AliasMap,
} from "./tags.ts";
export {
  MD5_RE,
  ORIGINAL_KEY_RE,
  DERIVATIVE_SIZES,
  isMd5,
  extensionOf,
  originalKey,
  downloadKey,
  derivativeKey,
  type DerivativeSize,
} from "./keys.ts";
export { md5Bytes, md5File } from "./md5.ts";
export { SchemaValidationError, parseWith, type ValidationIssue } from "./validate.ts";
export {
  stableStringify,
  stableStringifyLine,
  comparePhotos,
  sortPhotos,
  canonicalizePhoto,
  canonicalizePhotos,
  canonicalizeAliases,
  photosDocument,
  photosDocumentFor,
  configDocument,
  aliasesDocument,
  indexDocument,
  syncStateDocument,
  photosFileName,
  yearFromPhotosFileName,
  groupPhotosByYear,
  type JsonDocument,
} from "./canonical.ts";
export {
  serializeDocument,
  parseDocument,
  readJsonFile,
  writeJsonFile,
  writeFileAtomic,
  backupFile,
  defaultBackupDir,
  type WriteJsonOptions,
  type WriteJsonResult,
} from "./json-io.ts";
export {
  serializeLedgerEntry,
  parseLedger,
  readLedgerFile,
  appendLedgerEntries,
  latestByMd5,
  type ParsedLedger,
} from "./ledger.ts";
export { buildIndex, effectiveFeaturedTags } from "./build-index.ts";
