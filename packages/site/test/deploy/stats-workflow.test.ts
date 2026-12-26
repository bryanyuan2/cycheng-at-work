// @vitest-environment node
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const workflow = (name: string) => readFileSync(resolve(root, ".github/workflows", name), "utf8");
const stats = workflow("stats.yml");
const deploy = workflow("deploy.yml");
const [head = "", exportJob = "", deployJob = ""] = stats.split(/\n {2}(?:export|deploy):\n/);

describe("statistics workflow (configuration half)", () => {
  it("AC-17.4: runs at 00:17 in Taipei and by hand", () => {
    expect(head).toContain('- cron: "17 0 * * *"\n      timezone: "Asia/Taipei"');
    expect(head).toContain("\n  workflow_dispatch:\n");
  });

  it("AC-17.4: only the export job may write, and it pushes only the branch stats", () => {
    expect(head).toMatch(/\npermissions:\n {2}contents: read\n/);
    expect(stats.match(/contents: write/g)).toHaveLength(1);
    expect(exportJob).toMatch(/permissions:\n {6}contents: write\n/);
    expect(stats.match(/git push.*/g)).toEqual(["git push origin HEAD:refs/heads/stats"]);
  });

  it("AC-17.4: every step after the check waits for both secrets, whose values only the export step gets", () => {
    const steps = exportJob.split(/\n {6}- /).slice(1);
    const [check = "", ...rest] = steps;
    expect(check).toContain("READY: ${{ secrets.CLOUDFLARE_API_TOKEN != '' && secrets.CLOUDFLARE_ACCOUNT_ID != '' }}");
    expect(rest.length).toBeGreaterThan(4);
    for (const step of rest) expect(step).toContain("if: steps.setup.outputs.ready == 'true'");
    const holders = steps.filter((step) => /\$\{\{ secrets\.\w+ \}\}/.test(step));
    expect(holders).toHaveLength(1);
    expect(holders[0]).toContain("run: node packages/counter/src/export-cli.ts .stats");
  });

  it("AC-17.4: the deploy workflow runs afterwards and builds with the branch stats when there is one", () => {
    expect(deployJob).toContain("needs: export");
    expect(deployJob).toContain("if: needs.export.outputs.ready == 'true'");
    expect(deployJob).toContain("uses: ./.github/workflows/deploy.yml");
    expect(deployJob).toMatch(/\n {4}with:\n(?: {6}#.*\n)* {6}ref: main\n/); // the newest main, not the run's commit
    expect(deploy).toContain("\n  workflow_call:\n");
    expect(deploy).toContain("ref: ${{ inputs.ref }}");
    expect(deploy).toContain("SITE_STATS_DIR: ${{ github.workspace }}/.stats");
    expect(deploy).toMatch(/\n {12}2\) echo /);
    expect(deploy.indexOf("ls-remote")).toBeLessThan(deploy.indexOf("npm run build"));
  });
});
