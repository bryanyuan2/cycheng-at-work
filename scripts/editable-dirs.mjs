// Parses the "Editable directories" section of a task file. Shared by wave-check (scope check)
// and wave-analyze (overlap check between the tasks of a wave).
//
// A bullet lists its paths in backticks; a parenthetical note may add test directories, for example
//   - `packages/ui/src/` (header and menus; tests in packages/ui/test/)
//   - `packages/cli/src/` (tests in `packages/cli/test/` and `e2e/cli/`)

/** The text of a `## <name>` section of a task file, or "" when it is missing. */
export function section(text, name) {
  return text.split(`\n## ${name}\n`)[1]?.split(/\n## /)[0] ?? "";
}

/** Every backticked token of a text. */
export function ticks(text) {
  return [...text.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
}

/** Whether a token looks like a repo path (rather than a locale key prefix or prose). */
export function isRepoPath(p) {
  return /^(packages|docs|locales|tests|e2e|data|scripts|\.github)\/|^[\w.-]+\.md$/.test(p);
}

/**
 * Test directories named by "tests in <path>[, <path> and <path>]" notes inside parentheses,
 * with or without backticks. A note ends at ";" or at the closing parenthesis.
 */
export function testDirs(editable) {
  const out = [];
  for (const group of editable.matchAll(/\(([^)]*)\)/g)) {
    for (const note of group[1].matchAll(/\btests in\s+([^;]+)/gi)) {
      for (const raw of note[1].split(/,|\s+and\s+/)) {
        const p = (raw.trim().split(/\s+/)[0] ?? "").replace(/^`|`$/g, "").replace(/[.:]$/, "");
        if (/^[\w./-]+$/.test(p) && isRepoPath(p)) out.push(p);
      }
    }
  }
  return [...new Set(out)];
}

/**
 * Every path a task may change, from the text of its "Editable directories" section:
 * all backticked tokens (inside parentheses too) plus the test directories of "tests in" notes.
 * Entries ending in "/" are directories; others are files.
 */
export function editablePaths(editable) {
  return [...new Set([...ticks(editable), ...testDirs(editable)])];
}

/** Whether a changed repo path sits under one of the allowed paths. */
export function isAllowed(path, allowed) {
  return allowed.some((a) => (a.endsWith("/") ? path.startsWith(a) : path === a || path.startsWith(`${a}/`)));
}
