import type { SyncResult } from "./sync.ts";

export const NOTHING_TO_SYNC = "nothing to sync";

function list(title: string, keys: readonly string[], lines: string[]): void {
  if (keys.length === 0) return;
  lines.push(`${title} (${keys.length}):`);
  for (const key of keys) lines.push(`  ${key}`);
}

/** End-of-run summary: added, removed, skipped (FR-15); a dry run lists the keys instead. */
export function formatSyncSummary(result: SyncResult): string {
  if (result.nothingToSync) return NOTHING_TO_SYNC;
  const lines: string[] = [];
  if (result.dryRun) {
    lines.push("Dry run: nothing was changed.");
    list("Would add", result.added, lines);
    list("Would remove", result.removed, lines);
    list("Would skip (already done)", result.skipped, lines);
    return lines.join("\n");
  }
  lines.push("Sync summary:");
  lines.push(`  Processed photos: ${result.processed.length}`);
  lines.push(`  Added: ${result.added.length}`);
  lines.push(`  Removed: ${result.removed.length}`);
  lines.push(`  Skipped: ${result.skipped.length}`);
  if (result.unconfirmed.length > 0) lines.push(`  Not deleted (not confirmed): ${result.unconfirmed.length}`);
  return lines.join("\n");
}
