import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const scripts = fileURLToPath(new URL("../scripts/", import.meta.url));
let dir: string;

function write(path: string, text: string): void {
  mkdirSync(join(dir, dirname(path)), { recursive: true });
  writeFileSync(join(dir, path), text);
}

// A tiny repo: one spec file, one task that owns packages/x/src/, and two tests.
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "bug-context-"));
  for (const f of ["bug-context.mjs", "editable-dirs.mjs"]) {
    mkdirSync(join(dir, "scripts"), { recursive: true });
    copyFileSync(join(scripts, f), join(dir, "scripts", f));
  }
  write("docs/spec/fr-01-x.md", "- AC-1.1: Upload skips duplicate photos.\n- AC-1.2 (P1): Sync deletes hidden photos.\n- AC-1.10: Upload resumes.\n");
  write("docs/tasks/w1-x.md", "# w1-x\n\n## Editable directories\n\n- `packages/x/src/` (tests in packages/x/test/)\n\n## Done criteria\n\n- AC-1.1, 1.2\n");
  write("docs/tasks/ac-status.md", "| AC-1.1 | s | auto | w1-x | auto-pass |\n| AC-1.2 | s | manual | w1-x | todo |\n");
  write("packages/x/src/dedup.ts", "export const d = 1;\n");
  write("packages/x/test/dedup.test.ts", 'import { d } from "../src/dedup.js";\nit("AC-1.1: skips duplicates", () => {});\nit("AC-1.10: resumes", () => {});\n');
  write("packages/x/test/other.test.ts", 'it("AC-1.2: deletes", () => {});\n');
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function run(...args: string[]) {
  const r = spawnSync(process.execPath, [join(dir, "scripts/bug-context.mjs"), ...args], { encoding: "utf8" });
  return { status: r.status, out: `${r.stdout}${r.stderr}` };
}

describe("bug-context", () => {
  it("prints an AC's text, kind, owners, status and the tests that name it, without prefix matches", () => {
    const { status, out } = run("AC-1.1");
    expect(status).toBe(0);
    expect(out).toContain("## AC-1.1 (docs/spec/fr-01-x.md)\nUpload skips duplicate photos.");
    expect(out).toContain("kind: auto · owners: w1-x · status: auto-pass");
    expect(out).toContain("packages/x/test/dedup.test.ts:2");
    expect(out).not.toContain("dedup.test.ts:3");
  });

  it("prints the owner tasks of a path and the tests that import it", () => {
    const { out } = run("packages/x/src/dedup.ts", "scripts/other.mjs");
    expect(out).toContain("## packages/x/src/dedup.ts\nowner tasks: w1-x\ntests importing it:\n  packages/x/test/dedup.test.ts");
    expect(out).not.toContain("other.test.ts");
    expect(out).toContain("## scripts/other.mjs\nowner tasks: none");
  });

  it("--grep lists the ACs whose text holds every word", () => {
    const { out } = run("--grep", "upload", "DUPLICATE");
    expect(out).toContain('ACs matching "upload duplicate": 1');
    expect(out).toContain("AC-1.1 (fr-01-x.md, auto): Upload skips duplicate photos.");
    expect(out).not.toContain("AC-1.10 (");
  });

  it("exits 2 with usage when given nothing", () => {
    expect(run().status).toBe(2);
  });
});
