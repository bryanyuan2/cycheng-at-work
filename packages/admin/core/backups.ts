// Keeps only the latest N backups of each data file in data/.backup/. Node only.

import { readdir, rm } from "node:fs/promises";
import { join } from "node:path";

/** Default number of backups kept per data file. */
export const DEFAULT_KEEP_BACKUPS = 20;

// backupFile() names copies `<name>.<UTC timestamp>[-n].bak`; the timestamp sorts lexically, n counts collisions.
const BACKUP_NAME = /^(.+Z)(?:-(\d+))?\.bak$/;

function backupKey(rest: string): [string, number] | undefined {
  const m = BACKUP_NAME.exec(rest);
  if (!m) return undefined;
  return [m[1] as string, m[2] === undefined ? 0 : Number(m[2])];
}

/** Lists the backups of `fileName`, oldest first. */
export async function listBackups(backupDir: string, fileName: string): Promise<string[]> {
  let names: string[];
  try {
    names = await readdir(backupDir);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw err;
  }
  const prefix = `${fileName}.`;
  const keyed: { name: string; key: [string, number] }[] = [];
  for (const name of names) {
    if (!name.startsWith(prefix)) continue;
    const key = backupKey(name.slice(prefix.length));
    if (key) keyed.push({ name, key });
  }
  keyed.sort((a, b) => (a.key[0] < b.key[0] ? -1 : a.key[0] > b.key[0] ? 1 : a.key[1] - b.key[1]));
  return keyed.map((k) => k.name);
}

/** Deletes all but the newest `keep` backups of `fileName`. Returns the deleted names. */
export async function pruneBackups(backupDir: string, fileName: string, keep: number): Promise<string[]> {
  const all = await listBackups(backupDir, fileName);
  const excess = all.slice(0, Math.max(0, all.length - Math.max(0, keep)));
  await Promise.all(excess.map((name) => rm(join(backupDir, name), { force: true })));
  return excess;
}
