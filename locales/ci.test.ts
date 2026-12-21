import { describe, it, expect } from "vitest";
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, symlinkSync, copyFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { ESLint } from "eslint";
import tseslint from "typescript-eslint";

const root = join(import.meta.dirname, "..");
const ci = readFileSync(join(root, ".github/workflows/ci.yml"), "utf8");
const rootPkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { scripts: Record<string, string>; workspaces: string[] };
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
    for (const w of rootPkg.workspaces) expect(vitestConfig).toContain(`"${w}"`);
  });

  // Runs the real vitest.config.ts against a throwaway repo with one test per workspace.
  const runFixture = (tests: Record<string, string>) => {
    const dir = mkdtempSync(join(tmpdir(), "ci-fixture-"));
    try {
      symlinkSync(join(root, "node_modules"), join(dir, "node_modules"));
      copyFileSync(join(root, "vitest.config.ts"), join(dir, "vitest.config.ts"));
      writeFileSync(join(dir, "package.json"), JSON.stringify({ private: true, type: "module" }));
      for (const [ws, body] of Object.entries(tests)) {
        mkdirSync(join(dir, ws), { recursive: true });
        writeFileSync(join(dir, ws, "package.json"), JSON.stringify({ name: ws.replace("/", "-") }));
        writeFileSync(join(dir, ws, "x.test.ts"), `import { it, expect } from "vitest";\nit("t", () => { ${body}; });\n`);
      }
      const r = spawnSync("node", [join(root, "node_modules/vitest/vitest.mjs"), "run"], { cwd: dir, encoding: "utf8" });
      return { status: r.status, out: r.stdout + r.stderr };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };
  const pass = "expect(1).toBe(1)";
  const fail = "expect(1).toBe(2)";

  it("AC-9.3: a failing test in a package makes the run exit non-zero", () => {
    const r = runFixture({ "packages/good": pass, "packages/bad": fail, locales: pass });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/1 failed/);
    expect(r.out).toMatch(/2 passed/);
  }, 60000);

  it("AC-9.3: a failing test in locales makes the run exit non-zero", () => {
    const r = runFixture({ "packages/good": pass, locales: fail });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/1 failed/);
    expect(r.out).toMatch(/1 passed/);
  }, 60000);

  it("AC-9.3: a run that finds no tests fails instead of passing", () => {
    const dir = mkdtempSync(join(tmpdir(), "ci-fixture-"));
    try {
      symlinkSync(join(root, "node_modules"), join(dir, "node_modules"));
      copyFileSync(join(root, "vitest.config.ts"), join(dir, "vitest.config.ts"));
      writeFileSync(join(dir, "package.json"), JSON.stringify({ private: true, type: "module" }));
      mkdirSync(join(dir, "locales"));
      writeFileSync(join(dir, "locales", "package.json"), JSON.stringify({ name: "loc" }));
      const r = spawnSync("node", [join(root, "node_modules/vitest/vitest.mjs"), "run"], { cwd: dir, encoding: "utf8" });
      expect(r.status).not.toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60000);
});

describe("lint rules", () => {
  const flagged = async (src: string) => {
    // The snippet is linted in memory, so type-aware parsing (which needs a file on disk) is turned off.
    const eslint = new ESLint({ cwd: root, overrideConfig: { files: ["**/*.tsx"], ...tseslint.configs.disableTypeChecked } });
    const [r] = await eslint.lintText(src, { filePath: join(root, "packages/ui/src/PhotoCard.tsx") });
    return r?.messages.filter((m) => m.ruleId === "i18next/no-literal-string").length ?? 0;
  };

  it("AC-13.1: lint runs in CI and flags hard-coded JSX text", async () => {
    expect(ci).toContain("run: npm run lint");
    expect(rootPkg.scripts.lint).toMatch(/^eslint/);
    expect(await flagged("export const PhotoCard = () => <p>Hello world</p>;\n")).toBeGreaterThan(0);
    expect(await flagged("const t = (k: string) => k;\nexport const PhotoCard = () => <p>{t('x')}</p>;\n")).toBe(0);
  });

  it.each([
    ["alt", '<img alt="A sunset photo" />'],
    ["aria-label", '<button aria-label="Close dialog" />'],
    ["placeholder", '<input placeholder="Search photos" />'],
    ["title", '<span title="Sunset" />'],
    ["string expression child", '<p>{"Literal in expression"}</p>'],
    ["conditional child", '<p>{ok ? "Yes" : "No"}</p>'],
  ])("AC-13.1: flags a hard-coded %s", async (_name, jsx) => {
    expect(await flagged(`const ok = true;\nexport const PhotoCard = () => ${jsx};\n`)).toBeGreaterThan(0);
  });

  it("AC-13.1: does not flag non-visible attributes", async () => {
    const src = 'export const PhotoCard = () => <img className="h-4 w-4" src="/thumb/a.webp" />;\n';
    expect(await flagged(src)).toBe(0);
  });

  it("AC-13.13: CI runs both the key check and the literal-string lint", () => {
    expect(ci).toContain("run: npm run lint");
    expect(ci).toContain("run: npm run check:locales");
  });
});
