import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const script = fileURLToPath(new URL("../scripts/verify.mjs", import.meta.url));
const cleanEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")));
let dir: string;
let bin: string;

// A tiny repo whose checks are stubs: `npx` and both node scripts append to calls.log and pass.
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "verify-cache-"));
  bin = mkdtempSync(join(tmpdir(), "verify-cache-bin-"));
  writeFileSync(join(bin, "npx"), `#!/bin/sh\necho "npx $1" >> "${dir}/calls.log"\n`);
  chmodSync(join(bin, "npx"), 0o755);
  for (const p of ["locales/check-keys.mjs", "scripts/check-ac-coverage.mjs"]) {
    mkdirSync(join(dir, dirname(p)), { recursive: true });
    writeFileSync(join(dir, p), `import { appendFileSync } from "node:fs";\nappendFileSync("calls.log", "${p}\\n");\n`);
  }
  mkdirSync(join(dir, "node_modules"));
  writeFileSync(join(dir, ".gitignore"), "node_modules/\n.cache/\ncalls.log\n");
  writeFileSync(join(dir, "a.ts"), "export const a = 1;\n");
  const git = (...a: string[]) => spawnSync("git", a, { cwd: dir, env: cleanEnv });
  git("init", "-q");
  git("add", ".");
  git("-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-qm", "init");
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
  rmSync(bin, { recursive: true, force: true });
});

function verify(...args: string[]) {
  rmSync(join(dir, "calls.log"), { force: true });
  const r = spawnSync(process.execPath, [script, "--cwd", dir, ...args], {
    cwd: dir,
    encoding: "utf8",
    env: { ...cleanEnv, PATH: `${bin}:${process.env.PATH ?? ""}` },
  });
  return { status: r.status, out: `${r.stdout}${r.stderr}`, ran: existsSync(join(dir, "calls.log")) };
}

describe("verify pass cache", () => {
  it("skips the checks when the same working tree already passed", () => {
    expect(verify()).toMatchObject({ status: 0, ran: true });
    const again = verify();
    expect(again).toMatchObject({ status: 0, ran: false });
    expect(again.out).toContain("already passed");
  });

  it("reruns after a tracked or untracked file changes", () => {
    verify();
    writeFileSync(join(dir, "a.ts"), "export const a = 2;\n");
    expect(verify()).toMatchObject({ status: 0, ran: true });
    writeFileSync(join(dir, "b.ts"), "export const b = 1;\n");
    expect(verify()).toMatchObject({ status: 0, ran: true });
    writeFileSync(join(dir, "b.ts"), "export const b = 2;\n");
    expect(verify()).toMatchObject({ status: 0, ran: true });
    expect(verify().ran).toBe(false);
  });

  it("a plain run reuses a --task pass, but a --task run needs its own", () => {
    verify("--task", "w9-x");
    expect(verify().ran).toBe(false);
    expect(verify("--task", "w9-y").ran).toBe(true);
    expect(verify("--task", "w9-x").ran).toBe(false);
  });

  it("--fresh always reruns", () => {
    verify();
    expect(verify("--fresh").ran).toBe(true);
  });
});
