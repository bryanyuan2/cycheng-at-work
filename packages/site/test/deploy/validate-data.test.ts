// @vitest-environment node
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { makePhoto, photoId, writeDataDir } from "../fixtures.ts";

const script = resolve(import.meta.dirname, "../../../../scripts/validate-data.mjs");
let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "validate-data-"));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe("data validation before the build", () => {
  it("AC-9.2: valid data passes; a broken photos file makes the script exit non-zero", async () => {
    await writeDataDir(dir, [makePhoto({ id: photoId(1), takenAt: "2024-05-01T10:20:30+08:00" })]);
    expect(spawnSync("node", [script, dir]).status).toBe(0);
    writeFileSync(join(dir, "photos-2024.json"), JSON.stringify([{ id: "not-an-id" }]));
    const bad = spawnSync("node", [script, dir], { encoding: "utf8" });
    expect(bad.status).toBe(1);
    expect(bad.stderr).toContain("photos-2024.json");
  });
});

describe("common tags validation", () => {
  it("AC-8.44: a valid common-tags.json passes, an invalid one fails, and a missing one is fine", async () => {
    await writeDataDir(dir, [makePhoto({ id: photoId(1), takenAt: "2024-05-01T10:20:30+08:00" })]);
    expect(spawnSync("node", [script, dir]).status).toBe(0);
    writeFileSync(join(dir, "common-tags.json"), JSON.stringify(["cat", "台北"]));
    expect(spawnSync("node", [script, dir]).status).toBe(0);
    writeFileSync(join(dir, "common-tags.json"), JSON.stringify(["Yahoo office", "cat", "cat"]));
    const bad = spawnSync("node", [script, dir], { encoding: "utf8" });
    expect(bad.status).toBe(1);
    expect(bad.stderr).toContain("common-tags.json");
  });
});

describe("undated photos validation", () => {
  it("AC-5.6: photos-unknown.json is validated too, and a record with a year in it fails", async () => {
    const undated = makePhoto({ id: photoId(2), takenAt: "2026-11-02T09:00:00", dateSource: "file" });
    await writeDataDir(dir, [makePhoto({ id: photoId(1), takenAt: "2024-05-01T10:20:30+08:00" }), undated]);
    const ok = spawnSync("node", [script, dir], { encoding: "utf8" });
    expect(ok.status).toBe(0);
    expect(ok.stdout).toContain("(4 files)"); // index, config, photos-2024.json, photos-unknown.json
    writeFileSync(join(dir, "photos-unknown.json"), JSON.stringify([{ ...undated, year: 2026 }]));
    const bad = spawnSync("node", [script, dir], { encoding: "utf8" });
    expect(bad.status).toBe(1);
    expect(bad.stderr).toContain("photos-unknown.json");
  });
});
