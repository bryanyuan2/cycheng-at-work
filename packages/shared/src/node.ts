// Node-only API of @gallery/shared ("@gallery/shared/node"): file I/O, ledger and MD5 hashing.
// Used by cli and the admin server; never import this from browser code.

export { md5Bytes, md5File } from "./md5.ts";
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
export { parseLedger, readLedgerFile, appendLedgerEntries, latestByMd5, type ParsedLedger } from "./ledger.ts";
