import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { configDocument, photosDocumentFor } from "@gallery/shared";
import {
  defaultBackupDir,
  parseDocument,
  readJsonFile,
  writeFileAtomic,
  writeJsonFile,
} from "@gallery/shared/node";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "shared-io-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const childScript = join(import.meta.dirname, "helpers", "write-loop.ts");

async function runAndKill(file: string, delayMs: number): Promise<void> {
  const child = spawn(process.execPath, [childScript, file], { stdio: ["ignore", "pipe", "pipe"] });
  let stderr = "";
  child.stderr.on("data", (d) => (stderr += String(d)));
  const exited = new Promise<void>((resolve) => child.once("exit", () => resolve()));
  await new Promise<void>((resolve, reject) => {
    child.stdout.once("data", () => resolve());
    child.once("exit", (code) => reject(new Error(`child exited early (${code}): ${stderr}`)));
  });
  await new Promise((r) => setTimeout(r, delayMs));
  child.kill("SIGKILL");
  await exited;
}

describe("atomic write", () => {
  it(
    "AC-7.7: killing the process mid-write never leaves a corrupt or partial JSON file",
    async () => {
      const file = join(dir, "photos-2020.json");
      const doc = photosDocumentFor(2020);
      const seen = new Set<string>();
      let killedMidWrite = 0;
      for (let i = 0; i < 20; i++) {
        await runAndKill(file, 5 + ((i * 37) % 100));
        const text = readFileSync(file, "utf8");
        // Must be complete, valid JSON that passes the schema.
        const photos = parseDocument(text, doc, file);
        expect(photos.length).toBeGreaterThan(100);
        seen.add(photos[0]?.title.endsWith("v2") ? "v2" : "v1");
        const leftovers = readdirSync(dir).filter((n) => n.endsWith(".tmp"));
        if (leftovers.length > 0) killedMidWrite++;
        for (const t of leftovers) rmSync(join(dir, t));
      }
      // The kill really landed inside a write at least once (a temp file was left behind),
      // so the check above covered the interrupted case.
      expect(killedMidWrite).toBeGreaterThan(0);
      expect(readdirSync(dir)).toEqual(["photos-2020.json"]);
      expect(seen.size).toBeGreaterThan(0);
    },
    120_000,
  );

  it("AC-7.7: a failed write leaves the previous file intact and no temp file", async () => {
    const file = join(dir, "config.json");
    await writeJsonFile(file, { featuredLimit: 5 }, configDocument);
    const before = readFileSync(file, "utf8");
    await expect(writeJsonFile(file, { featuredLimit: -1 }, configDocument)).rejects.toThrow(/featuredLimit/);
    // Rename fails (target is a non-empty directory) after the temp file was written.
    const dirTarget = join(dir, "sub");
    mkdirSync(dirTarget);
    writeFileSync(join(dirTarget, "keep"), "");
    await expect(writeFileAtomic(dirTarget, "{}\n")).rejects.toThrow();
    expect(readFileSync(file, "utf8")).toBe(before);
    expect(readdirSync(dir).filter((n) => n.endsWith(".tmp"))).toEqual([]);
  });

  it("AC-7.7: backs up the previous version to data/.backup before overwriting", async () => {
    const dataDir = join(dir, "data");
    const file = join(dataDir, "config.json");
    mkdirSync(dataDir);
    const first = await writeJsonFile(file, { featuredLimit: 5 }, configDocument, { backup: true });
    expect(first.backupPath).toBeUndefined();
    const original = readFileSync(file, "utf8");
    const second = await writeJsonFile(file, { featuredLimit: 6 }, configDocument, { backup: true });
    expect(second.backupPath?.startsWith(join(dataDir, ".backup"))).toBe(true);
    expect(defaultBackupDir(file)).toBe(join(dataDir, ".backup"));
    expect(readFileSync(second.backupPath as string, "utf8")).toBe(original);
    const third = await writeJsonFile(file, { featuredLimit: 7 }, configDocument, { backup: true });
    expect(third.backupPath).not.toBe(second.backupPath);
    expect(readdirSync(join(dataDir, ".backup"))).toHaveLength(2);
    // No change -> no write and no backup.
    expect(await writeJsonFile(file, { featuredLimit: 7 }, configDocument, { backup: true })).toEqual({ written: false });
  });

  it("reads and validates a file, reporting the path on errors", async () => {
    const file = join(dir, "config.json");
    writeFileSync(file, '{"featuredLimit": 3}');
    expect(await readJsonFile(file, configDocument)).toEqual({ featuredTags: [], featuredLimit: 3, defaultLicense: "by-nc-sa" });
    writeFileSync(file, '{"featuredLimit": ');
    await expect(readJsonFile(file, configDocument)).rejects.toThrow(file);
  });
});
