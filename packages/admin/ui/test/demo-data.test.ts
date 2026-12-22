// AC-8.38: the local preview's sample data generator (scripts/demo/) writes only under .cache/demo/.
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { indexDocument, photosDocumentFor, yearFromPhotosFileName } from "@gallery/shared";
import { readJsonFile } from "@gallery/shared/node";
import {
  DEMO_ADMIN_CACHE_DIR,
  DEMO_ADMIN_DATA_DIR,
  DEMO_ADMIN_DIST,
  DEMO_ROOT,
  DEMO_SITE_DATA_DIR,   REPO_ROOT,
  assertDemoDir,
  demoPhotos,
  writeDemoData,
} from "../../../../scripts/demo/data.ts";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "demo-data-"));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe("demo data", () => {
  it("AC-8.38: every demo path is under .cache/demo/, and the demo scripts use only those", () => {
    expect(relative(REPO_ROOT, DEMO_ROOT)).toBe(join(".cache", "demo"));
    for (const p of [DEMO_SITE_DATA_DIR, DEMO_ADMIN_DATA_DIR, DEMO_ADMIN_CACHE_DIR, DEMO_ADMIN_DIST]) expect(relative(DEMO_ROOT, p)).not.toMatch(/^\.\./);
    const pkg = JSON.parse(readFileSync(join(REPO_ROOT, "package.json"), "utf8")) as { scripts: Record<string, string> };
    expect(pkg.scripts.demo).toBe("node scripts/demo/site.ts");
    expect(pkg.scripts["demo:admin"]).toBe("node scripts/demo/admin.ts");
    for (const [script, dataConst] of [
      ["site.ts", "DEMO_SITE_DATA_DIR"],
      ["admin.ts", "DEMO_ADMIN_DATA_DIR"],
    ] as const) {
      const text = readFileSync(join(REPO_ROOT, "scripts/demo", script), "utf8");
      expect(text).toContain(`writeDemoData(${dataConst})`);
      // No other data, cache or dist directory is named.
      expect(text).not.toMatch(/["'`][^"'`]*\b(data|\.cache|dist)\/?["'`]/);
    }
    const admin = readFileSync(join(REPO_ROOT, "scripts/demo/admin.ts"), "utf8");
    expect(admin).toMatch(/outDir: distDir/);
    expect(admin).toMatch(/"--data-dir", dataDir, "--cache-dir", cacheDir, "--dist-dir", distDir/);
  });

  it("AC-8.38: the site and admin demos use separate directories, so both can run at once", () => {
    const site = [DEMO_SITE_DATA_DIR];
    const admin = [DEMO_ADMIN_DATA_DIR, DEMO_ADMIN_CACHE_DIR, DEMO_ADMIN_DIST];
    const nested = (a: string, b: string) => {
      const rel = relative(a, b);
      return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
    };
    for (const s of site) {
      for (const a of admin) {
        expect(s).not.toBe(a);
        expect(nested(s, a), `${a} inside ${s}`).toBe(false);
        expect(nested(a, s), `${s} inside ${a}`).toBe(false);
      }
    }
    // The admin's data, cache and build do not overlap either.
    for (const a of admin) for (const b of admin) if (a !== b) expect(nested(a, b), `${b} inside ${a}`).toBe(false);
  });

  it("AC-8.38: the generator refuses the repo's data/ and any other repo directory outside .cache/demo/", async () => {
    expect(() => assertDemoDir(join(REPO_ROOT, "data"))).toThrow(/data\//);
    expect(() => assertDemoDir(join(REPO_ROOT, "data", "demo"))).toThrow(/data\//);
    expect(() => assertDemoDir(join(REPO_ROOT, ".cache"))).toThrow(/\.cache\/demo/);
    expect(() => assertDemoDir(join(REPO_ROOT, "packages/admin/dist"))).toThrow(/\.cache\/demo/);
    expect(assertDemoDir(DEMO_SITE_DATA_DIR)).toBe(DEMO_SITE_DATA_DIR);
    await expect(writeDemoData(join(REPO_ROOT, "data"))).rejects.toThrow(/data\//);
  });

  it("AC-8.38: the generated data is complete and valid, with every shooting field in use", async () => {
    const out = await writeDemoData(join(dir, "data"));
    const names = readdirSync(out).sort();
    expect(names).toEqual(expect.arrayContaining(["aliases.json", "config.json", "index.json", "ledger.jsonl"]));
    const yearFiles = names.filter((n) => yearFromPhotosFileName(n) !== undefined);
    expect(yearFiles.length).toBeGreaterThan(1);
    let total = 0;
    for (const name of yearFiles) total += (await readJsonFile(join(out, name), photosDocumentFor(yearFromPhotosFileName(name) as number))).length;
    expect(total).toBe(demoPhotos().length);
    const index = await readJsonFile(join(out, "index.json"), indexDocument);
    expect(index.tags.length).toBeGreaterThan(8);
    const withShooting = demoPhotos().filter((p) => p.exif.focalLength !== undefined && p.exif.exposureTime !== undefined);
    expect(withShooting.length).toBeGreaterThan(0);
    expect(existsSync(join(REPO_ROOT, "data", "demo"))).toBe(false);
  });
});
