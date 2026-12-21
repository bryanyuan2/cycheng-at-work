import { spawnSync } from "node:child_process";
import { accessSync, constants, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const repo = fileURLToPath(new URL("..", import.meta.url));
const hook = join(repo, ".githooks/pre-push");
// Git exports GIT_DIR and other GIT_* variables to hooks; drop them so the git commands
// below act on the temp repo, not on the repo that is pushing.
const cleanEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")));
let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "git-hooks-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("pre-push hook", () => {
  it("is executable and runs npm run verify", () => {
    expect(() => accessSync(hook, constants.X_OK)).not.toThrow();
    expect(readFileSync(hook, "utf8")).toMatch(/^npm run --silent verify$/m);
  });

  it("skips the checks when the push only deletes branches", () => {
    const zero = "0".repeat(40);
    const r = spawnSync("/bin/sh", [hook, "origin", "url"], {
      input: `(delete) ${zero} refs/heads/old ${"a".repeat(40)}\n`,
      encoding: "utf8",
      env: { ...process.env, PATH: "" },
    });
    expect(r.status).toBe(0);
    expect(r.stdout).not.toContain("npm run verify");
  });

  it("is enabled by the prepare script through core.hooksPath", () => {
    const pkg = JSON.parse(readFileSync(join(repo, "package.json"), "utf8")) as { scripts: Record<string, string> };
    expect(pkg.scripts.prepare).toBe("node scripts/install-hooks.mjs");
    expect(spawnSync("git", ["init", "-q"], { cwd: dir, env: cleanEnv }).status).toBe(0);
    expect(
      spawnSync(process.execPath, [join(repo, "scripts/install-hooks.mjs")], { cwd: dir, env: cleanEnv }).status,
    ).toBe(0);
    const r = spawnSync("git", ["config", "--get", "core.hooksPath"], { cwd: dir, encoding: "utf8", env: cleanEnv });
    expect(r.stdout.trim()).toBe(".githooks");
  });
});
