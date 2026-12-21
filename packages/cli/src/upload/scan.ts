import { readdir } from "node:fs/promises";
import { join, relative, sep } from "node:path";

/**
 * Lists every file under `root` recursively, as sorted relative POSIX paths. Hidden entries
 * (names starting with ".", such as .DS_Store) are system files, not photos, and are left out.
 */
export async function scanFolder(root: string): Promise<string[]> {
  const out: string[] = [];
  async function walk(dir: string): Promise<void> {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith(".")) continue;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) await walk(full);
      else if (entry.isFile()) out.push(relative(root, full).split(sep).join("/"));
    }
  }
  await walk(root);
  return out.sort();
}
