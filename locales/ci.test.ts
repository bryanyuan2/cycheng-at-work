import { describe, it, expect } from "vitest";
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, symlinkSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { ESLint } from "eslint";

const root = join(import.meta.dirname, "..");
const ci = readFileSync(join(root, ".github/workflows/ci.yml"), "utf8");
const rootPkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const vitestConfig = readFileSync(join(root, "vitest.config.ts"), "utf8");

describe("CI workflow", () => {
  it("AC-9.3: job is named ci and triggers on pull_request and push to main", () => {
    expect(ci).toMatch(/^jobs:\n {2}ci:/m);
    expect(ci).toMatch(/^ {2}pull_request:/m);
    expect(ci).toMatch(/^ {2}push:\n {4}branches: \[main\]/m);
  });

  it("AC-9.3: runs every required step", () => {
    for (const s of ["npm ci", "npm run typecheck", "npm run lint", "npm test", "npm run check:locales", "node scripts/check-ac-coverage.mjs"])
      expect(ci).toContain(`run: ${s}`);
    expect(ci).not.toMatch(/check-ac-coverage\.mjs --wave/);
  });

  it("AC-9.3: npm test runs vitest and the config covers every workspace", () => {
    expect(rootPkg.scripts.test).toMatch(/^vitest run/);
    for (const w of rootPkg.workspaces as string[]) expect(vitestConfig).toContain(`"${w}"`);
  });

  it("AC-9.3: a failing test in any workspace makes the run exit non-zero", () => {
    const dir = mkdtempSync(join(tmpdir(), "ci-fixture-"));
    symlinkSync(join(root, "node_modules"), join(dir, "node_modules"));
    copyFileSync(join(root, "vitest.config.ts"), join(dir, "vitest.config.ts"));
    writeFileSync(join(dir, "package.json"), JSON.stringify({ private: true, type: "module" }));
    for (const [name, body] of [["good", "expect(1).toBe(1)"], ["bad", "expect(1).toBe(2)"]] as const) {
      mkdirSync(join(dir, "packages", name), { recursive: true });
      writeFileSync(join(dir, "packages", name, "package.json"), JSON.stringify({ name }));
      writeFileSync(join(dir, "packages", name, "x.test.ts"), `import { it, expect } from "vitest";\nit("t", () => { ${body}; });\n`);
    }
    mkdirSync(join(dir, "locales"));
    writeFileSync(join(dir, "locales", "package.json"), JSON.stringify({ name: "loc" }));
    const r = spawnSync("node", [join(root, "node_modules/vitest/vitest.mjs"), "run"], { cwd: dir, encoding: "utf8" });
    expect(r.status).not.toBe(0);
    expect(r.stdout + r.stderr).toMatch(/1 failed/);
    expect(r.stdout + r.stderr).toMatch(/1 passed/);
  }, 60000);
});

describe("lint rules", () => {
  it("AC-13.1: lint runs in CI and flags hard-coded JSX text", async () => {
    expect(ci).toContain("run: npm run lint");
    expect(rootPkg.scripts.lint).toMatch(/^eslint/);
    const eslint = new ESLint({ cwd: root });
    const [bad] = await eslint.lintText("export const Comp = () => <p>Hello world</p>;\n", { filePath: join(root, "packages/ui/src/A.tsx") });
    expect(bad?.messages.some((m) => m.ruleId === "i18next/no-literal-string")).toBe(true);
    const [ok] = await eslint.lintText("export const Comp = () => <p>{t('x')}</p>;\nconst t = (k: string) => k;\n", { filePath: join(root, "packages/ui/src/A.tsx") });
    expect(ok?.messages.some((m) => m.ruleId === "i18next/no-literal-string")).toBe(false);
  });

  it("AC-13.13: CI runs both the key check and the literal-string lint", () => {
    expect(ci).toContain("run: npm run lint");
    expect(ci).toContain("run: npm run check:locales");
  });
});
