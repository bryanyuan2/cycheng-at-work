import { STATS_FILE, parseWith, statsSchema, type Stats } from "@gallery/shared";
import { basePath } from "../env.ts";

/** The published statistics; null when the site was built without any (404). Throws on any other failure. */
export async function loadStats(): Promise<Stats | null> {
  const response = await fetch(`${basePath()}data/${STATS_FILE}`);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`${STATS_FILE}: HTTP ${String(response.status)}`);
  return parseWith(statsSchema, await response.json(), STATS_FILE);
}
