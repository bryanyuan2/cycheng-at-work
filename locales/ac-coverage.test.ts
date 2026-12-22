import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const script = fileURLToPath(new URL("../scripts/check-ac-coverage.mjs", import.meta.url));
let dir: string;

// A tiny repo: wave 1 has w1-base, wave 2 has two parallel tasks w2-a and w2-b, wave 3 has w3-c.
function writeRepo(testedAcs: string[]): void {
  mkdirSync(join(dir, "docs/spec"), { recursive: true });
  mkdirSync(join(dir, "docs/tasks"), { recursive: true });
  mkdirSync(join(dir, "test"), { recursive: true });
  writeFileSync(join(dir, "docs/spec/fr-01-x.md"), ["- AC-1.1: base", "- AC-1.2: a", "- AC-1.3: b", "- AC-1.4: a and b", "- AC-1.5: a and c"].join("\n"));
  const task = (acs: string) => `# t\n\n## Done criteria\n\n- ${acs}\n\n## Out of scope\n`;
  writeFileSync(join(dir, "docs/tasks/w1-base.md"), task("AC-1.1"));
  writeFileSync(join(dir, "docs/tasks/w2-a.md"), task("AC-1.2, 1.4, 1.5"));
  writeFileSync(join(dir, "docs/tasks/w2-b.md"), task("AC-1.3, 1.4"));
  writeFileSync(join(dir, "docs/tasks/w3-c.md"), task("AC-1.5"));
  const row = (ac: string, owners: string) => `| ${ac} | text | auto | ${owners} | todo |`;
  writeFileSync(
    join(dir, "docs/tasks/ac-status.md"),
    [row("AC-1.1", "w1-base"), row("AC-1.2", "w2-a"), row("AC-1.3", "w2-b"), row("AC-1.4", "w2-a, w2-b"), row("AC-1.5", "w2-a, w3-c")].join("\n") + "\n",
  );
  writeFileSync(join(dir, "test/x.test.ts"), testedAcs.map((ac) => `it("${ac}: ok", () => {});`).join("\n"));
}

function run(...args: string[]) {
  const r = spawnSync(process.execPath, [script, ...args], { cwd: dir, encoding: "utf8" });
  return { status: r.status, out: `${r.stdout}${r.stderr}` };
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "ac-coverage-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("check-ac-coverage --task", () => {
  it("passes on a task branch that has only its own and earlier-wave tests", () => {
    writeRepo(["AC-1.1", "AC-1.2"]);
    const r = run("--task", "w2-a");
    expect(r.out).toContain("auto ACs due by task w2-a without a test: none");
    expect(r.status).toBe(0);
  });

  it("requires the task's own ACs and earlier waves' ACs, but not a sibling's or a later co-owner's", () => {
    writeRepo([]);
    const r = run("--task", "w2-a");
    // AC-1.3 belongs to sibling w2-b, AC-1.4 is shared with w2-b, AC-1.5 is shared with w3-c.
    expect(r.out).toContain("auto ACs due by task w2-a without a test: AC-1.1, AC-1.2\n");
    expect(r.status).toBe(1);
  });

  it("--wave still requires every AC whose owners are all in that wave or earlier", () => {
    writeRepo(["AC-1.1", "AC-1.2"]);
    const r = run("--wave", "2");
    expect(r.out).toContain("auto ACs due by wave 2 without a test: AC-1.3, AC-1.4\n");
    expect(r.status).toBe(1);
  });

  it("refuses --wave and --task together, and a malformed task name", () => {
    writeRepo([]);
    expect(run("--wave", "2", "--task", "w2-a").status).toBe(2);
    expect(run("--task", "cli").status).toBe(2);
  });
});
