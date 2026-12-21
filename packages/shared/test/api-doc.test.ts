import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const script = fileURLToPath(new URL("../../../scripts/gen-shared-api.mjs", import.meta.url));

describe("packages/shared/API.md", () => {
  it("is up to date with the exported API (run: node scripts/gen-shared-api.mjs)", () => {
    const r = spawnSync(process.execPath, [script, "--check"], { encoding: "utf8" });
    expect(r.stderr).toBe("");
    expect(r.status).toBe(0);
  }, 30_000);
});
