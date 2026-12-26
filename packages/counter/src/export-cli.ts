// Usage: node packages/counter/src/export-cli.ts <checkout of the branch stats>
// Reads CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID. Run by .github/workflows/stats.yml.
import { databaseId, exportCounts, fetchCounts, lastFullDay } from "./export.ts";

const dir = process.argv[2];
const token = process.env.CLOUDFLARE_API_TOKEN ?? "";
const accountId = process.env.CLOUDFLARE_ACCOUNT_ID ?? "";

try {
  if (dir === undefined) throw new Error("name the folder of the branch stats");
  if (token === "" || accountId === "") throw new Error("CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID must be set");
  const day = lastFullDay(new Date());
  const written = await exportCounts(dir, day, () => fetchCounts({ accountId, token, databaseId: databaseId() }));
  console.log(written ? `exported the counts through ${day}` : `${day} is already exported; nothing changed`);
} catch (error) {
  console.error(`export failed: ${error instanceof Error ? error.message : "unknown error"}`);
  process.exitCode = 1;
}
