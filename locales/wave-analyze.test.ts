import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const script = fileURLToPath(new URL("../scripts/wave-analyze.mjs", import.meta.url));
const repo = fileURLToPath(new URL("..", import.meta.url));
let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "wave-analyze-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function run(wave: number, root: string) {
  const r = spawnSync(process.execPath, [script, String(wave), "--root", root], { encoding: "utf8" });
  return { status: r.status, out: r.stdout };
}

function task(name: string, body: { read: string; dirs: string; done: string; skip?: string }) {
  const sections = [
    ["Goal", "Do it."],
    ["Files to read", body.read],
    ["Editable directories", body.dirs],
    ["Do not modify", "- `docs/spec/`"],
    ["Deliverables", "- code"],
    ["Done criteria", body.done],
    ["Out of scope", "- nothing"],
  ].filter(([s]) => s !== body.skip);
  const text = `# ${name}\n\n> Wave: 7 · Suggested model: low\n\n${sections.map(([s, b]) => `## ${s}\n\n${b}\n`).join("\n")}`;
  writeFileSync(join(dir, "docs/tasks", `${name}.md`), text);
}

function fixture() {
  mkdirSync(join(dir, "docs/spec"), { recursive: true });
  mkdirSync(join(dir, "docs/tasks"), { recursive: true });
  writeFileSync(join(dir, "docs/spec/fr-01-a.md"), "# FR-1\n\n- AC-1.1: one\n- AC-1.2: two\n");
  writeFileSync(join(dir, "docs/spec/fr-02-b.md"), "# FR-2\n\n- AC-2.1: three\n");
  writeFileSync(
    join(dir, "docs/spec/open-questions.md"),
    "| # | Question | Options | Affects | Owner decision |\n| --- | --- | --- | --- | --- |\n| 3 | Pick one | a or b | FR-2 |  |\n",
  );
  writeFileSync(
    join(dir, "docs/tasks/ac-status.md"),
    ["AC-1.1", "AC-1.2", "AC-2.1"].map((a) => `| ${a} | x | auto | w7-a | todo |`).join("\n") + "\n",
  );
}

describe("wave-analyze", () => {
  it("passes on wave 2 of this repo", () => {
    const r = run(2, repo);
    expect(r.out).toContain("wave-analyze 2: PASS");
    expect(r.status).toBe(0);
  });

  it("fails when two tasks of a wave share editable directories or locale prefixes", () => {
    fixture();
    task("w7-a", {
      read: "- `docs/spec/fr-01-a.md`",
      dirs: "- `packages/x/`\n- `locales/` (additions only under the `a.` prefix)",
      done: "- AC-1.1 to AC-1.2",
    });
    task("w7-b", {
      read: "- `docs/spec/fr-01-a.md`\n- `docs/spec/fr-02-b.md`",
      dirs: "- `packages/x/sub/`\n- `locales/` (additions only under the `a.` and `b.` prefixes)",
      done: "- AC-1.1",
    });
    const r = run(7, dir);
    expect(r.status).toBe(1);
    expect(r.out).toContain("overlapping editable directories packages/x/ and packages/x/sub/");
    expect(r.out).toContain("both add locale keys under a.");
    expect(r.out).toContain("open question #3 (Pick one) affects FR-2 and has no owner decision");
  });

  it("fails on a missing section, a missing file to read or an unknown AC, and warns on unread spec files and open questions", () => {
    fixture();
    task("w7-a", {
      read: "- `docs/spec/fr-01-a.md` (see `ignored.md`)\n- `docs/spec/fr-09-missing.md`",
      dirs: "- `packages/x/`",
      done: "- AC-1.1, 1.2\n- AC-2.1\n- AC-3.1",
      skip: "Deliverables",
    });
    const r = run(7, dir);
    expect(r.status).toBe(1);
    expect(r.out).toContain('w7-a: missing section "## Deliverables"');
    expect(r.out).toContain("file to read does not exist: docs/spec/fr-09-missing.md");
    expect(r.out).not.toContain("ignored.md");
    expect(r.out).toContain("AC-3.1 is not in the spec");
    expect(r.out).toContain("AC-2.1 comes from docs/spec/fr-02-b.md");
    expect(r.out).not.toContain("open question #3");
  });

  it("fails when no task declares the wave", () => {
    fixture();
    const r = run(7, dir);
    expect(r.status).toBe(1);
    expect(r.out).toContain('no task file declares "> Wave: 7"');
  });
});
