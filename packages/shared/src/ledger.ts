// data/ledger.jsonl: append-only, one JSON object per line, last entry per MD5 wins.

import { open, readFile, type FileHandle } from "node:fs/promises";
import { ledgerEntrySchema, type LedgerEntry } from "./schemas.ts";
import { stableStringifyLine } from "./canonical.ts";
import { parseWith } from "./validate.ts";

/** One ledger line (with trailing newline), keys in canonical order. */
export function serializeLedgerEntry(entry: LedgerEntry, source = "ledger entry"): string {
  const parsed = parseWith(ledgerEntrySchema, entry, source);
  return `${stableStringifyLine(parsed)}\n`;
}

export interface ParsedLedger {
  entries: LedgerEntry[];
  /**
   * True when the last line had no newline and was not valid JSON, i.e. an append that was
   * cut off. It is skipped: the ledger is a completion marker, so a torn line never completed.
   */
  droppedPartialLine: boolean;
}

/** Parses ledger text. Any invalid complete line throws with its line number. */
export function parseLedger(text: string, source = "ledger.jsonl"): ParsedLedger {
  const lines = text.split("\n");
  const last = lines.pop() ?? "";
  let droppedPartialLine = false;
  const entries: LedgerEntry[] = [];
  const parseLine = (line: string, n: number) => {
    let raw: unknown;
    try {
      raw = JSON.parse(line);
    } catch (e) {
      throw new Error(`Invalid JSON in ${source} line ${n}: ${(e as Error).message}`, { cause: e });
    }
    entries.push(parseWith(ledgerEntrySchema, raw, `${source} line ${n}`));
  };
  lines.forEach((line, i) => {
    if (line.trim() !== "") parseLine(line, i + 1);
  });
  if (last.trim() !== "") {
    try {
      JSON.parse(last);
    } catch {
      droppedPartialLine = true;
    }
    if (!droppedPartialLine) parseLine(last, lines.length + 1);
  }
  return { entries, droppedPartialLine };
}

/** Reads the ledger file; a missing file is an empty ledger. */
export async function readLedgerFile(path: string): Promise<ParsedLedger> {
  try {
    return parseLedger(await readFile(path, "utf8"), path);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return { entries: [], droppedPartialLine: false };
    throw e;
  }
}

/** Byte offset just after the last "\n" in the file, or 0 when there is none. */
async function endOfLastCompleteLine(fh: FileHandle, size: number): Promise<number> {
  const chunk = Buffer.alloc(64 * 1024);
  let end = size;
  while (end > 0) {
    const start = Math.max(0, end - chunk.length);
    const { bytesRead } = await fh.read(chunk, 0, end - start, start);
    const i = chunk.subarray(0, bytesRead).lastIndexOf(0x0a);
    if (i >= 0) return start + i + 1;
    end = start;
  }
  return 0;
}

/**
 * Validates and appends entries, fsyncing before returning. Earlier complete lines are never
 * rewritten; a torn final line (an append cut off by a crash) is truncated away first, since
 * an incomplete completion mark never counted.
 */
export async function appendLedgerEntries(path: string, entries: readonly LedgerEntry[]): Promise<void> {
  if (entries.length === 0) return;
  const text = entries.map((e) => serializeLedgerEntry(e, path)).join("");
  const fh = await open(path, "a+");
  try {
    const { size } = await fh.stat();
    if (size > 0) {
      const keep = await endOfLastCompleteLine(fh, size);
      if (keep < size) await fh.truncate(keep);
    }
    await fh.appendFile(text, "utf8");
    await fh.sync();
  } finally {
    await fh.close();
  }
}

/** Latest entry for each MD5 (the last line wins). */
export function latestByMd5(entries: readonly LedgerEntry[]): Map<string, LedgerEntry> {
  const out = new Map<string, LedgerEntry>();
  for (const e of entries) out.set(e.md5, e);
  return out;
}
