// Reads the data/ directory written by an upload run.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { photosDocumentFor, yearFromPhotosFileName } from "@gallery/shared";
import type { LedgerEntry, Photo } from "@gallery/shared";
import { parseDocument, parseLedger } from "@gallery/shared/node";

export function readPhotos(dataDir: string): Photo[] {
  if (!existsSync(dataDir)) return [];
  const out: Photo[] = [];
  for (const name of readdirSync(dataDir).sort()) {
    const year = yearFromPhotosFileName(name);
    if (year === undefined) continue;
    out.push(...parseDocument(readFileSync(join(dataDir, name), "utf8"), photosDocumentFor(year)));
  }
  return out;
}

export function readLedger(dataDir: string): LedgerEntry[] {
  const path = join(dataDir, "ledger.jsonl");
  return existsSync(path) ? parseLedger(readFileSync(path, "utf8")).entries : [];
}

/** Every file under `dir` with its content, for "nothing changed" checks. */
export function snapshotDir(dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!existsSync(dir)) return out;
  const walk = (d: string, prefix: string): void => {
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      const rel = `${prefix}${entry.name}`;
      if (entry.isDirectory()) walk(join(d, entry.name), `${rel}/`);
      else out[rel] = readFileSync(join(d, entry.name)).toString("base64");
    }
  };
  walk(dir, "");
  return out;
}

/** Photo record without the fields that depend on when the run happened. */
export function stable(photo: Photo): Omit<Photo, "uploadedAt"> {
  const rest: Partial<Photo> = { ...photo };
  delete rest.uploadedAt;
  return rest as Omit<Photo, "uploadedAt">;
}
