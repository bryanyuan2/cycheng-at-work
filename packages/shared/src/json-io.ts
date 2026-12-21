// Validated JSON reads and atomic, optionally backed-up JSON writes.

import { randomBytes } from "node:crypto";
import { copyFile, mkdir, open, readFile, rename, unlink } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import type { z } from "zod";
import { stableStringify, type JsonDocument } from "./canonical.ts";
import { parseWith } from "./validate.ts";

/**
 * Validates `value` against the document schema, puts arrays in canonical order and
 * returns the exact text that would be written. Throws SchemaValidationError when invalid.
 */
export function serializeDocument<S extends z.ZodType>(value: unknown, doc: JsonDocument<S>, source = "data"): string {
  const parsed = parseWith(doc.schema, value, source);
  const canonical = doc.canonicalize(parsed);
  // Re-validate after canonicalization so a faulty canonicalizer can never write bad data.
  parseWith(doc.schema, canonical, source);
  return stableStringify(canonical);
}

/** Parses JSON text and validates it; errors name `source`. */
export function parseDocument<S extends z.ZodType>(text: string, doc: JsonDocument<S>, source = "data"): z.output<S> {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    throw new Error(`Invalid JSON in ${source}: ${(e as Error).message}`, { cause: e });
  }
  return parseWith(doc.schema, raw, source);
}

/** Reads and validates a JSON file. */
export async function readJsonFile<S extends z.ZodType>(path: string, doc: JsonDocument<S>): Promise<z.output<S>> {
  return parseDocument(await readFile(path, "utf8"), doc, path);
}

/** data/.backup next to the file, e.g. data/photos-2024.json -> data/.backup. */
export function defaultBackupDir(filePath: string): string {
  return join(dirname(filePath), ".backup");
}

function timestampForFileName(d: Date): string {
  return d.toISOString().replace(/[:.]/g, "-");
}

/**
 * Copies `filePath` into `backupDir` as `<name>.<UTC timestamp>[-n].bak` and returns the backup path.
 * Pruning old backups is left to the caller.
 */
export async function backupFile(filePath: string, backupDir = defaultBackupDir(filePath), now = new Date()): Promise<string> {
  await mkdir(backupDir, { recursive: true });
  const base = `${basename(filePath)}.${timestampForFileName(now)}`;
  for (let n = 0; ; n++) {
    const target = join(backupDir, n === 0 ? `${base}.bak` : `${base}-${n}.bak`);
    try {
      await copyFile(filePath, target, 1 /* COPYFILE_EXCL */);
      return target;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
    }
  }
}

/**
 * Writes text atomically: write to a temp file in the same directory, fsync, then rename over
 * the target. A crash at any point leaves either the old or the new complete file.
 */
export async function writeFileAtomic(path: string, text: string): Promise<void> {
  const dir = dirname(path);
  const tmp = join(dir, `.${basename(path)}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`);
  try {
    const fh = await open(tmp, "wx");
    try {
      await fh.writeFile(text, "utf8");
      await fh.sync();
    } finally {
      await fh.close();
    }
    await rename(tmp, path);
  } catch (e) {
    await unlink(tmp).catch(() => undefined);
    throw e;
  }
  // Persist the rename itself; not supported on every platform, so best effort.
  try {
    const dh = await open(dir, "r");
    try {
      await dh.sync();
    } finally {
      await dh.close();
    }
  } catch {
    // ignore
  }
}

export interface WriteJsonOptions {
  /** Back up the current file before overwriting it. `true` uses defaultBackupDir(path). */
  backup?: boolean | { dir: string };
}

export interface WriteJsonResult {
  /** False when the file already had identical content and was left untouched. */
  written: boolean;
  backupPath?: string;
}

/**
 * Validates, canonicalizes and atomically writes a JSON document. Invalid data throws
 * SchemaValidationError and the file is not touched. Identical content is not rewritten.
 */
export async function writeJsonFile<S extends z.ZodType>(
  path: string,
  value: unknown,
  doc: JsonDocument<S>,
  options: WriteJsonOptions = {},
): Promise<WriteJsonResult> {
  const text = serializeDocument(value, doc, path);
  let current: string | undefined;
  try {
    current = await readFile(path, "utf8");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
  }
  if (current === text) return { written: false };
  let backupPath: string | undefined;
  if (current !== undefined && options.backup) {
    const dir = options.backup === true ? defaultBackupDir(path) : options.backup.dir;
    backupPath = await backupFile(path, dir);
  }
  await writeFileAtomic(path, text);
  return backupPath === undefined ? { written: true } : { written: true, backupPath };
}
