// @vitest-environment node
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PHONE_QUERY } from "../../src/gallery/phone-query.ts";
import { withPreloads } from "../../src/features/preload/preload.ts";
import { writeSharePages } from "../../src/features/share-preview/plugin.ts";
import { sharePageHtml } from "../../src/features/share-preview/preview.ts";
import { makePhoto, photoId, syntheticPhotos, writeDataDir } from "../fixtures.ts";

const INDEX_HTML = '<!doctype html>\n<html>\n  <head>\n    <title>Gallery</title>\n  </head>\n  <body></body>\n</html>\n';
const options = { siteUrl: "https://user.example.test", cdnUrl: "https://cdn.example.test", base: "/gallery/" };

let dir: string;
let dataDir: string;
let out: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "share-preview-"));
  dataDir = join(dir, "data");
  out = join(dir, "dist");
  mkdirSync(dataDir);
  mkdirSync(out);
  writeFileSync(join(out, "index.html"), INDEX_HTML);
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe("share previews", () => {
  it("AC-8.12: a page per public photo has Open Graph title and absolute image and page URLs", () => {
    const photo = makePhoto({ id: photoId("p"), title: 'Sea "wave" <1>' });
    const html = sharePageHtml(INDEX_HTML, photo, options);
    expect(html).toContain('<meta property="og:title" content="Sea &quot;wave&quot; &lt;1&gt;" />');
    expect(html).toContain(`<meta property="og:image" content="https://cdn.example.test/large/${photo.id}.webp" />`);
    expect(html).toContain(`<meta property="og:url" content="https://user.example.test/gallery/photo/${photo.id}/" />`);
    expect(html).not.toContain("originals/");
    expect(html.indexOf("og:title")).toBeLessThan(html.indexOf("</head>"));
  });

  it("AC-8.5: no page is written for a hidden photo and no file under dist contains its id", async () => {
    const hidden = photoId("hidden");
    await writeDataDir(dataDir, [makePhoto({ id: photoId("a") }), makePhoto({ id: hidden, takenAt: "2023-01-01T00:00:00+08:00", hidden: true })]);
    expect(await writeSharePages(out, dataDir, options)).toBe(1);
    expect(existsSync(join(out, "photo", photoId("a"), "index.html"))).toBe(true);
    expect(existsSync(join(out, "photo", hidden))).toBe(false);
    for (const file of readdirSync(out, { recursive: true, encoding: "utf8" })) {
      if (file.endsWith(".html")) expect(readFileSync(join(out, file), "utf8")).not.toContain(hidden);
    }
  });

  it("AC-8.76: a share page preloads its photo's year file and, per viewport, the image the photo page requests", () => {
    const dated = makePhoto({ id: photoId("p"), takenAt: "2024-03-03T10:00:00+08:00" });
    const html = sharePageHtml(withPreloads(INDEX_HTML, { ...options, localeFile: "assets/zh-TW-x.js" }), dated, options);
    const head = html.slice(0, html.indexOf("</head>"));
    expect(head).toContain('<link rel="preload" href="/gallery/data/photos-2024.json" as="fetch" crossorigin="anonymous" />');
    expect(head).toContain(`<link rel="preload" href="https://cdn.example.test/medium/${dated.id}.webp" as="image" media="${PHONE_QUERY}" fetchpriority="high" />`);
    expect(head).toContain(`<link rel="preload" href="https://cdn.example.test/large/${dated.id}.webp" as="image" media="not all and ${PHONE_QUERY}" fetchpriority="high" />`);
    expect(head).toContain('<link rel="preload" href="/gallery/data/index.json" as="fetch" crossorigin="anonymous" />');
    expect(head).toContain('<link rel="modulepreload" crossorigin href="/gallery/assets/zh-TW-x.js" />');
    expect(head.match(/rel="preload"/g)).toHaveLength(4);
    const undated = makePhoto({ id: photoId("u"), dateSource: "file" });
    expect(sharePageHtml(INDEX_HTML, undated, options)).toContain('href="/gallery/data/photos-unknown.json"');
  });

  it("AC-8.76: without a CDN there is no preconnect", () => {
    expect(withPreloads(INDEX_HTML, { base: "/", cdnUrl: "", localeFile: undefined })).not.toContain("preconnect");
  });

  it("AC-8.38: share pages contain no placeholder-host URL even when the preview setting is set", async () => {
    process.env.VITE_PLACEHOLDER_IMAGES = "1";
    try {
      await writeDataDir(dataDir, [makePhoto({ id: photoId("a") })]);
      await writeSharePages(out, dataDir, options);
      expect(readFileSync(join(out, "photo", photoId("a"), "index.html"), "utf8")).not.toContain("placehold");
    } finally {
      delete process.env.VITE_PLACEHOLDER_IMAGES;
    }
  });

  it("AC-8.12: 200 synthetic photos take well under the 60 s budget for 2000 (measurement)", async () => {
    await writeDataDir(dataDir, syntheticPhotos(200));
    const start = performance.now();
    const count = await writeSharePages(out, dataDir, options);
    const seconds = (performance.now() - start) / 1000;
    expect(count).toBe(200);
    expect(seconds * 10).toBeLessThan(60);
  });
});
