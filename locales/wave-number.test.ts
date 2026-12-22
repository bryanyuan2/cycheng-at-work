import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { isTaskName, parseWave, waveOfTask, waveOfTaskFile } from "../scripts/wave-number.mjs";

const coverage = fileURLToPath(new URL("../scripts/check-ac-coverage.mjs", import.meta.url));
const analyze = fileURLToPath(new URL("../scripts/wave-analyze.mjs", import.meta.url));
let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "wave-number-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("decimal wave numbers", () => {
  it("parses integer and one-step decimal waves, and orders 3 < 3.1 < 4", () => {
    expect(parseWave("3")).toBe(3);
    expect(parseWave("3.1")).toBe(3.1);
    expect(Number.isNaN(parseWave("x"))).toBe(true);
    expect(Number.isNaN(parseWave("3."))).toBe(true);
    expect(isTaskName("w3.1-ui")).toBe(true);
    expect(isTaskName("w3-site")).toBe(true);
    expect(isTaskName("cli")).toBe(false);
    expect(waveOfTask("w3.1-ui")).toBe(3.1);
    expect(waveOfTask(" w4-sync")).toBe(4);
    expect(waveOfTask("owner")).toBe(99);
    expect(waveOfTaskFile("# t\n\n> Wave: 3.1 · Suggested model: strong\n")).toBe(3.1);
    expect(waveOfTaskFile("# t\n\n> Wave: 3 · Suggested model: strong\n")).toBe(3);
    const waves = ["w4-sync", "w3.1-ui", "w3-site"].map((t) => waveOfTask(t)).sort((a, b) => a - b);
    expect(waves).toEqual([3, 3.1, 4]);
  });

  it("check-ac-coverage --wave 3.1 requires wave 3.1 ACs but not wave 4 ones, and a w3.1 task name is accepted", () => {
    mkdirSync(join(dir, "docs/spec"), { recursive: true });
    mkdirSync(join(dir, "docs/tasks"), { recursive: true });
    mkdirSync(join(dir, "test"), { recursive: true });
    writeFileSync(join(dir, "docs/spec/fr-01-x.md"), "- AC-1.1: a\n- AC-1.2: b\n- AC-1.3: c\n");
    const task = (acs: string) => `# t\n\n## Done criteria\n\n- ${acs}\n\n## Out of scope\n`;
    writeFileSync(join(dir, "docs/tasks/w3-a.md"), task("AC-1.1"));
    writeFileSync(join(dir, "docs/tasks/w3.1-b.md"), task("AC-1.2 (see w3.1-b)"));
    writeFileSync(join(dir, "docs/tasks/w4-c.md"), task("AC-1.3"));
    const row = (ac: string, owner: string) => `| ${ac} | text | auto | ${owner} | todo |`;
    writeFileSync(join(dir, "docs/tasks/ac-status.md"), [row("AC-1.1", "w3-a"), row("AC-1.2", "w3.1-b"), row("AC-1.3", "w4-c")].join("\n") + "\n");
    const run = (tested: string[], ...args: string[]) => {
      writeFileSync(join(dir, "test/x.test.ts"), tested.map((ac) => `it("${ac}: ok", () => {});`).join("\n"));
      return spawnSync(process.execPath, [coverage, ...args], { cwd: dir, encoding: "utf8" }).status;
    };
    expect(run(["AC-1.1"], "--wave", "3.1")).toBe(1);
    expect(run(["AC-1.1", "AC-1.2"], "--wave", "3.1")).toBe(0);
    expect(run(["AC-1.1", "AC-1.2"], "--task", "w3.1-b")).toBe(0);
    expect(run(["AC-1.1"], "--wave", "3")).toBe(0);
    expect(run([], "--wave", "x")).toBe(2);
  });

  it("wave-analyze accepts integer waves as before and refuses a malformed wave", () => {
    const r = spawnSync(process.execPath, [analyze, "3", "--root", fileURLToPath(new URL("..", import.meta.url))], { encoding: "utf8" });
    expect(r.stdout).toContain("wave 3 tasks: w3-admin-ui, w3-site");
    const bad = spawnSync(process.execPath, [analyze, "3.x"], { encoding: "utf8" });
    expect(bad.status).toBe(2);
  });
});
