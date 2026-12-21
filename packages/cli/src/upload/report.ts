import type { FileItem, UploadResult } from "./upload.ts";

function list(title: string, items: readonly FileItem[], lines: string[]): void {
  if (items.length === 0) return;
  lines.push(`${title}:`);
  for (const item of items) lines.push(`  ${item.file}${item.reason ? ` (${item.reason})` : ""}`);
}

/**
 * The end-of-run summary (FR-1): added, skipped as duplicates, skipped as unsupported, failed.
 * A dry run also lists every file it would add or skip.
 */
export function formatSummary(result: UploadResult): string {
  const lines: string[] = [];
  const verb = result.dryRun ? "Would be" : "";
  if (result.dryRun) {
    lines.push("Dry run: nothing was uploaded or written.");
    list(result.mode === "upload" ? "Would add" : "Would update", result.mode === "upload" ? result.added : result.updated, lines);
    if (result.mode === "upload") list("Would reprocess (--force)", result.updated, lines);
    list("Would skip as duplicates", result.duplicates, lines);
    list("Would skip as deleted", result.ignored, lines);
    list("Would skip as previously failed", result.previouslyFailed, lines);
    list("Would skip as not uploaded yet", result.notUploaded, lines);
  }
  list("Skipped as unsupported", result.unsupported, lines);
  list("Failed", result.failed, lines);
  lines.push("Summary:");
  if (result.mode === "upload") {
    lines.push(`  ${verb ? `${verb} added` : "Added"}: ${result.added.length}`);
    if (result.updated.length > 0) lines.push(`  ${verb ? `${verb} reprocessed` : "Reprocessed"}: ${result.updated.length}`);
  } else {
    lines.push(`  ${verb ? `${verb} updated` : "Updated"}: ${result.updated.length}`);
    lines.push(`  Skipped as not uploaded yet: ${result.notUploaded.length}`);
  }
  lines.push(`  Skipped as duplicates: ${result.duplicates.length}`);
  if (result.ignored.length > 0) lines.push(`  Skipped as deleted: ${result.ignored.length}`);
  if (result.previouslyFailed.length > 0) {
    lines.push(`  Skipped as previously failed (rerun with --retry-failed): ${result.previouslyFailed.length}`);
  }
  lines.push(`  Skipped as unsupported: ${result.unsupported.length}`);
  lines.push(`  Failed: ${result.failed.length}`);
  return lines.join("\n");
}
