// The daily export of the counts to the branch `stats` (FR-17). Node only; not part of the Worker.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  VIEW_COUNTS_FILE,
  addDays,
  dailyViewsDocument,
  dailyViewsFileName,
  viewCountsDocument,
  viewCountsSchema,
  type DailyViews,
  type ViewCounts,
} from "@gallery/shared";
import { readJsonFile, serializeDocument, writeFileAtomic } from "@gallery/shared/node";

const TIME_ZONE = "Asia/Taipei";

/** The last complete day in Taipei: the day before the current one. */
export function lastFullDay(now: Date): string {
  // en-CA writes a date as YYYY-MM-DD.
  return addDays(new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(now), -1);
}

/** People each photo gained since the previous export; a count that went down is no gain. */
export function gains(before: ViewCounts["people"], after: ViewCounts["people"]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [id, people] of Object.entries(after)) {
    const gain = people - (before[id] ?? 0);
    if (gain > 0) out[id] = gain;
  }
  return out;
}

export interface Credentials {
  accountId: string;
  token: string;
  databaseId: string;
}

/** Every count of the D1 database. Errors name neither the token nor the account. */
export async function fetchCounts({ accountId, token, databaseId }: Credentials): Promise<ViewCounts["people"]> {
  let status: number;
  let body: unknown;
  try {
    const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}/d1/database/${databaseId}/query`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ sql: "SELECT id, people FROM photo" }),
    });
    status = response.status;
    body = await response.json();
  } catch {
    // The original error can hold the address, and with it the account id.
    throw new Error("the Cloudflare API could not be reached or did not answer with JSON");
  }
  if (status !== 200) throw new Error(`the Cloudflare API answered ${String(status)}; check the token's permission (Account, D1, Read) and the account id`);
  const { success, result } = body as { success?: unknown; result?: { success?: unknown; results?: unknown }[] };
  const rows = Array.isArray(result) ? result[0]?.results : undefined;
  if (success !== true || result?.[0]?.success !== true || !Array.isArray(rows)) throw new Error("the Cloudflare API reported an error for the query");
  const entries = (rows as { id: string; people: number }[]).map((row) => [row.id, row.people] as const);
  const parsed = viewCountsSchema.shape.people.safeParse(Object.fromEntries(entries));
  if (!parsed.success) throw new Error("the database answered something else than photo ids with their counts");
  return parsed.data;
}

/**
 * Writes the counts of `day` into `dir`, the checkout of the branch `stats`. Returns false when the
 * day is already covered; then nothing changes.
 */
export async function exportCounts(dir: string, day: string, load: () => Promise<ViewCounts["people"]>): Promise<boolean> {
  const countsPath = join(dir, VIEW_COUNTS_FILE);
  const dailyPath = join(dir, dailyViewsFileName(day));
  const before = existsSync(countsPath) ? await readJsonFile(countsPath, viewCountsDocument) : undefined;
  const daily: DailyViews = existsSync(dailyPath) ? await readJsonFile(dailyPath, dailyViewsDocument) : {};
  if (before && before.through >= day) return false;

  const people = await load();
  // The branch is the backup: a database that was lost or created again must not overwrite it.
  const [had, has] = [Object.keys(before?.people ?? {}).length, Object.keys(people).length];
  if (has < had / 2) {
    throw new Error(`the database has ${String(has)} photos and the last export ${String(had)}; restore the counts first (packages/counter/README.md)`);
  }
  // Both texts are ready and valid before the first file changes. counts.json goes last: after a
  // crash in between, the next run finds the day not covered and writes the same gains again.
  const dailyText = serializeDocument({ ...daily, [day]: gains(before?.people ?? {}, people) }, dailyViewsDocument, dailyPath);
  const countsText = serializeDocument({ through: day, people }, viewCountsDocument, countsPath);
  await writeFileAtomic(dailyPath, dailyText);
  await writeFileAtomic(countsPath, countsText);
  return true;
}

/** The database of the deployed Worker, from its `wrangler.jsonc` (which has no comments). */
export function databaseId(): string {
  const config = JSON.parse(readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8")) as { d1_databases: { database_id: string }[] };
  const id = config.d1_databases[0]?.database_id;
  if (id === undefined) throw new Error("wrangler.jsonc names no D1 database");
  return id;
}
