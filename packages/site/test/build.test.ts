// @vitest-environment node
// Builds the real site with `vite build` against a temporary data directory.
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { build, type InlineConfig } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { COMMON_TAGS_FILE, buildIndex, commonTagsDocument, indexDocument } from "@gallery/shared";
import { writeJsonFile } from "@gallery/shared/node";
import { prepareSiteData, siteConfigOf } from "../src/build/data-step.ts";
import { sharePageHtml } from "../src/features/share-preview/preview.ts";
import { makePhoto, photoId, syntheticPhotos, writeDataDir } from "./fixtures.ts";

const siteRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const tokensPath = resolve(siteRoot, "../ui/src/styles/tokens.css");
const HIDDEN = [photoId("hidden-1"), photoId("hidden-2"), photoId("hidden-undated")];
const UNDATED = photoId("undated");

let dir: string;
let dataDir: string;
let dist: string;

function walk(root: string): string[] {
  return readdirSync(root).flatMap((name) => {
    const p = join(root, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

async function buildSite(outDir: string, extra: InlineConfig = {}): Promise<void> {
  process.env.SITE_DATA_DIR = dataDir;
  process.env.VITE_BASE_PATH = "/gallery/";
  process.env.VITE_CDN_BASE_URL = "https://cdn.example.test";
  // The local preview's opt-in is set on purpose: a production build must drop it (AC-8.38).
  process.env.VITE_PLACEHOLDER_IMAGES = "1";
  // Vitest sets NODE_ENV=test, which Vite would treat as a non-production build; build as `vite build` does.
  const nodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = extra.mode === "development" ? "development" : "production";
  try {
    await build({ configFile: join(siteRoot, "vite.config.ts"), logLevel: "silent", ...extra, build: { outDir, emptyOutDir: true } });
  } finally {
    process.env.NODE_ENV = nodeEnv;
  }
}

function cssBytes(outDir: string): Buffer[] {
  return walk(join(outDir, "assets"))
    .filter((f) => f.endsWith(".css"))
    .map((f) => readFileSync(f));
}

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "site-build-"));
  dataDir = join(dir, "data");
  dist = join(dir, "dist");
  const photos = [
    ...syntheticPhotos(60, 4, [2023, 2024]),
    makePhoto({ id: HIDDEN[0], takenAt: "2024-03-03T10:00:00+08:00", hidden: true, tags: ["secret"] }),
    // A year that holds only a hidden photo gets no file at all.
    makePhoto({ id: HIDDEN[1], takenAt: "2010-03-03T10:00:00+08:00", hidden: true }),
    // Undated photos (W4.91) go to photos-unknown.json; the hidden one is not published.
    makePhoto({ id: UNDATED, takenAt: "2026-11-02T09:00:00", dateSource: "file" }),
    makePhoto({ id: HIDDEN[2], takenAt: "2026-11-03T09:00:00", dateSource: "file", hidden: true }),
  ];
  await writeDataDir(dataDir, photos, { creatorName: "Build Author" });
  // Files that must never be published.
  writeFileSync(join(dataDir, "ledger.jsonl"), `{"md5":"${HIDDEN[0] ?? ""}"}\n`);
  writeFileSync(join(dataDir, ".sync-state.json"), `{"v":1,"photos":{"${HIDDEN[0] ?? ""}":{}}}\n`);
  writeFileSync(join(dataDir, "aliases.json"), "{}\n");
  mkdirSync(join(dataDir, ".backup"));
  writeFileSync(join(dataDir, ".backup", "photos-2024.json.bak"), HIDDEN[0] ?? "");
  mkdirSync(join(dataDir, ".cache"));
  writeFileSync(join(dataDir, ".cache", "x"), HIDDEN[0] ?? "");
  await buildSite(dist);
}, 120_000);

afterAll(() => {
  delete process.env.VITE_PLACEHOLDER_IMAGES;
  rmSync(dir, { recursive: true, force: true });
});

/** Built from parts: only the URL-function test may spell the placeholder host. */
const PLACEHOLDER_HOST = ["placehold", "co"].join(".");

describe("site build", () => {
  it("AC-8.5: dist holds no hidden photo data and only index.json, photos-YYYY.json, photos-unknown.json and config.json", () => {
    const files = walk(dist).map((f) => relative(dist, f));
    for (const f of walk(dist)) {
      const text = readFileSync(f, "utf8");
      for (const id of HIDDEN) expect(text.includes(id), `${relative(dist, f)} contains a hidden id`).toBe(false);
    }
    const data = files.filter((f) => f.startsWith("data/")).sort();
    expect(data).toEqual(["data/config.json", "data/index.json", "data/photos-2023.json", "data/photos-2024.json", "data/photos-unknown.json"]);
    for (const banned of ["ledger.jsonl", ".backup", ".sync-state.json", ".cache", "aliases.json", "admin"]) {
      expect(files.some((f) => f.includes(banned)), banned).toBe(false);
    }
    const published = JSON.parse(readFileSync(join(dist, "data/photos-2024.json"), "utf8")) as { hidden: boolean }[];
    expect(published.every((p) => !p.hidden)).toBe(true);
    expect(readFileSync(join(dist, "404.html"), "utf8")).toContain('"/gallery/"');
  });

  it("AC-8.84: every page links the site icon under the base path, and the icon files are in dist", () => {
    const html = readFileSync(join(dist, "index.html"), "utf8");
    const share = sharePageHtml(html, makePhoto({ id: photoId("icon") }), { siteUrl: "https://user.example.test", cdnUrl: "https://cdn.example.test", base: "/gallery/" });
    for (const page of [html, share]) {
      const links = page.match(/<link rel="(?:icon|apple-touch-icon)"[^>]*>/g) ?? [];
      expect(links.map((link) => /href="([^"]*)"/.exec(link)?.[1])).toEqual(["/gallery/favicon.ico", "/gallery/favicon.svg", "/gallery/apple-touch-icon.png"]);
    }
    const ico = readFileSync(join(dist, "favicon.ico"));
    expect([ico.readUInt16LE(0), ico.readUInt16LE(2)]).toEqual([0, 1]);
    const widths = Array.from({ length: ico.readUInt16LE(4) }, (_, i) => ico.readUInt8(6 + 16 * i));
    expect(widths.sort((a, b) => a - b)).toEqual([16, 32, 48]);
    const png = readFileSync(join(dist, "apple-touch-icon.png"));
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([180, 180]);
    expect(readFileSync(join(dist, "favicon.svg"), "utf8")).toContain('viewBox="0 0 16 16"');
  });

  it("AC-8.64: the build copies photos-unknown.json like a year file, without hidden photos", () => {
    const undated = JSON.parse(readFileSync(join(dist, "data/photos-unknown.json"), "utf8")) as { id: string; year?: number }[];
    expect(undated.map((p) => p.id)).toEqual([UNDATED]);
    expect(undated.every((p) => p.year === undefined)).toBe(true);
    const index = JSON.parse(readFileSync(join(dist, "data/index.json"), "utf8")) as { undatedCount: number; photoYears: Record<string, unknown> };
    expect(index.undatedCount).toBe(1);
    expect(index.photoYears[UNDATED]).toBe("unknown");
  });

  it("AC-8.5: the data step fails when index.json differs from buildIndex() of the public photos", async () => {
    const stale = join(dir, "stale");
    cpSync(dataDir, stale, { recursive: true });
    const index = buildIndex([makePhoto({ id: photoId("other") })]);
    await writeJsonFile(join(stale, "index.json"), index, indexDocument);
    await expect(prepareSiteData(stale)).rejects.toThrow(/index\.json/);
    writeFileSync(join(stale, "photos-2024.json"), "[{}]\n");
    await expect(prepareSiteData(stale)).rejects.toThrow();
  });

  it("AC-12.6: the production CSS is at most 50 KB gzipped", () => {
    const total = cssBytes(dist).reduce((sum, b) => sum + gzipSync(b).length, 0);
    expect(total).toBeGreaterThan(0);
    expect(total).toBeLessThanOrEqual(51_200);
  });

  it("AC-8.76: the main script stays within its size budget and holds no Leaflet code", () => {
    const html = readFileSync(join(dist, "index.html"), "utf8");
    const main = /<script type="module"[^>]* src="\/gallery\/([^"]+)"/.exec(html)?.[1];
    const js = readFileSync(join(dist, main ?? "missing"));
    expect(gzipSync(js).length).toBeLessThanOrEqual(205_000);
    // A class name only Leaflet's own code writes; it must be in a chunk, and not in this one.
    const holders = walk(join(dist, "assets")).filter((f) => f.endsWith(".js") && readFileSync(f, "utf8").includes("leaflet-zoom-animated"));
    expect(holders).toHaveLength(1);
    expect(relative(dist, holders[0] ?? "")).not.toBe(main);
  });

  it("AC-8.76: index.html hints the CDN, the locale chunk and index.json once each, and no year file or image", () => {
    const html = readFileSync(join(dist, "index.html"), "utf8");
    const head = html.slice(0, html.indexOf("</head>"));
    const links = [...head.matchAll(/<link rel="(preconnect|modulepreload|preload)"[^>]*>/g)].map((m) => m[0]);
    expect(links).toHaveLength(3);
    expect(links[0]).toBe('<link rel="preconnect" href="https://cdn.example.test" />');
    const locale = /^<link rel="modulepreload" crossorigin href="\/gallery\/(assets\/zh-TW-[^"]+\.js)" \/>$/.exec(links[1] ?? "")?.[1];
    expect(readFileSync(join(dist, locale ?? "missing"), "utf8")).toContain("工作相片記錄");
    expect(links[2]).toBe('<link rel="preload" href="/gallery/data/index.json" as="fetch" crossorigin="anonymous" />');
  });

  it("AC-12.2: changing --primary in the ui tokens changes the site's built CSS", async () => {
    const tokens = readFileSync(tokensPath, "utf8");
    expect(tokens).toMatch(/--primary: #1d4ed8;/);
    const changed = join(dir, "tokens.css");
    // Same file with one token changed; @source keeps pointing at the ui sources.
    writeFileSync(
      changed,
      tokens.replace("--primary: #1d4ed8;", "--primary: #123456;").replace('@source "../";', `@source "${resolve(dirname(tokensPath), "..")}";`),
    );
    const before = cssBytes(dist).map((b) => b.toString()).join("");
    const dist2 = join(dir, "dist2");
    await buildSite(dist2, { resolve: { alias: { "@gallery/ui/styles/tokens.css": changed } } });
    const after = cssBytes(dist2).map((b) => b.toString()).join("");
    expect(before).toMatch(/--primary:\s*#1d4ed8/i);
    expect(after).toMatch(/--primary:\s*#123456/);
    expect(after).not.toMatch(/--primary:\s*#1d4ed8/i);
    expect(after).not.toBe(before);
  }, 120_000);

  it("AC-8.38: a production build with the placeholder opt-in set contains no placeholder host in dist/", async () => {
    const offenders = walk(dist).filter((f) => readFileSync(f).toString("latin1").includes(PLACEHOLDER_HOST));
    expect(offenders.map((f) => relative(dist, f))).toEqual([]);
    // The scan is not vacuous: a development-mode build of the same sources keeps the placeholder branch.
    const devDist = join(dir, "dist-dev");
    await buildSite(devDist, { mode: "development" });
    expect(walk(devDist).some((f) => readFileSync(f).toString("latin1").includes(PLACEHOLDER_HOST))).toBe(true);
  }, 120_000);

  it("AC-8.44: with no common-tags.json the build succeeds and the bundle carries no common tags", async () => {
    // The main build above ran on a data directory without the file.
    expect(walk(dist).some((f) => f.endsWith(".js"))).toBe(true);
    const data = await prepareSiteData(dataDir);
    expect(data).not.toHaveProperty("commonTags");
    expect(siteConfigOf(data.config)).toEqual({ creatorName: "Build Author" });
  });

  it("AC-8.44: with a common-tags.json the bundle still carries no common tags and the file is not copied", async () => {
    const withTags = join(dir, "with-common-tags");
    cpSync(dataDir, withTags, { recursive: true });
    await writeJsonFile(join(withTags, COMMON_TAGS_FILE), ["zz-common-marker", "cat"], commonTagsDocument);
    const data = await prepareSiteData(withTags);
    expect(data).not.toHaveProperty("commonTags");
    expect(siteConfigOf(data.config)).toEqual({ creatorName: "Build Author" });
    expect([...data.files.keys()]).not.toContain(COMMON_TAGS_FILE);
    const previous = dataDir;
    dataDir = withTags;
    const out = join(dir, "dist-common");
    try {
      await buildSite(out);
    } finally {
      dataDir = previous;
    }
    const files = walk(out).map((f) => relative(out, f));
    expect(files.some((f) => f.includes("common-tags"))).toBe(false);
    expect(files.filter((f) => f.startsWith("data/")).sort()).toEqual(["data/config.json", "data/index.json", "data/photos-2023.json", "data/photos-2024.json", "data/photos-unknown.json"]);
    const js = walk(out).filter((f) => f.endsWith(".js")).map((f) => readFileSync(f, "utf8")).join("");
    expect(js).not.toContain("zz-common-marker");
  }, 120_000);
});
