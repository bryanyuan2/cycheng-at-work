// @vitest-environment node
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const workflow = readFileSync(resolve(root, ".github/workflows/deploy.yml"), "utf8");

/** The text of one top-level job. */
function job(name: string): string {
  const start = workflow.indexOf(`\n  ${name}:\n`);
  expect(start).toBeGreaterThan(-1);
  const rest = workflow.slice(start + 1);
  const next = rest.slice(1).search(/\n {2}[a-z-]+:\n/);
  return next < 0 ? rest : rest.slice(0, next + 1);
}

describe("deploy workflow (configuration half)", () => {
  it("AC-9.2: runs on push to main and has the Pages permissions", () => {
    expect(workflow).toMatch(/\non:\n {2}push:\n {4}branches: \[main\]/);
    expect(workflow).toMatch(/\npermissions:\n {2}pages: write\n {2}id-token: write\n {2}contents: read\n/);
  });

  it("AC-9.2: validation runs before the build, and the deploy job needs the build job", () => {
    const build = job("build");
    expect(build.indexOf("node scripts/validate-data.mjs")).toBeGreaterThan(-1);
    expect(build.indexOf("node scripts/validate-data.mjs")).toBeLessThan(build.indexOf("npm run build"));
    expect(build.indexOf("npm run build")).toBeLessThan(build.indexOf("actions/upload-pages-artifact"));
    const deploy = job("deploy");
    expect(deploy).toMatch(/needs: build/);
    expect(deploy).toMatch(/uses: actions\/deploy-pages@/);
    expect(build).not.toMatch(/deploy-pages/);
  });

  it("AC-9.2: build settings come from repository variables", () => {
    for (const name of ["VITE_BASE_PATH", "VITE_CDN_BASE_URL", "VITE_SITE_URL", "VITE_GISCUS_REPO", "VITE_GISCUS_REPO_ID", "VITE_GISCUS_CATEGORY", "VITE_GISCUS_CATEGORY_ID", "VITE_COUNTER_URL"]) {
      expect(workflow).toContain(`${name}: \${{ vars.${name} }}`);
    }
  });
});
