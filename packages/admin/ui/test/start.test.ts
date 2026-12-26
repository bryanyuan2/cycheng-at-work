import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { request as httpRequest } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { md5Bytes } from "@gallery/shared/node";
import { buildUi, injectPage, openerFor, startAdmin } from "../../src/index.ts";
import type { StartedAdmin } from "../../src/index.ts";
import { samplePhotos, writeDataDir } from "../../test/fixtures.ts";

let root: string;
let started: StartedAdmin | undefined;
const TOKEN = "fixed-test-token";

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), "admin-start-"));
  await writeDataDir(join(root, "data"), samplePhotos(5), {}, { creatorName: "Owner" });
  mkdirSync(join(root, "dist", "assets"), { recursive: true });
  writeFileSync(join(root, "dist", "index.html"), "<!doctype html><html><head><title></title></head><body></body></html>");
  writeFileSync(join(root, "dist", "assets", "app.js"), "console.log(1)");
  mkdirSync(join(root, ".cache", "thumbs"), { recursive: true });
});
afterEach(async () => {
  await started?.server.close();
  started = undefined;
  rmSync(root, { recursive: true, force: true });
});

function get(url: string, headers: Record<string, string> = {}): Promise<{ status: number; type: string; body: Buffer }> {
  return new Promise((resolve, reject) => {
    const req = httpRequest(url, { headers }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (c: Buffer) => chunks.push(c));
      res.on("end", () => resolve({ status: res.statusCode ?? 0, type: res.headers["content-type"] ?? "", body: Buffer.concat(chunks) }));
    });
    req.on("error", reject);
    req.end();
  });
}

const start = () => startAdmin({ dataDir: join(root, "data"), cacheDir: join(root, ".cache"), distDir: join(root, "dist"), token: TOKEN });

describe("start script", () => {
  it("serves the page same-origin with the token and only the config facts the UI needs", async () => {
    started = await start();
    const page = await get(`${started.url}/`);
    expect(page.status).toBe(200);
    const html = page.body.toString("utf8");
    expect(html).toContain(`<meta name="admin-token" content="${TOKEN}" />`);
    expect(html).toContain(`<script id="admin-config" type="application/json">{"creatorNameSet":true}</script>`);
    expect(html).not.toContain("Owner");
    expect((await get(`${started.url}/assets/app.js`)).status).toBe(200);
  });

  it("regression: a start replaces an older UI build instead of serving it", async () => {
    const dist = join(root, "dist");
    await buildUi(dist);
    const html = readFileSync(join(dist, "index.html"), "utf8");
    expect(html).toContain('<div id="root">');
    const script = /src="\/(assets\/[^"]+\.js)"/.exec(html)?.[1] ?? "";
    expect(existsSync(join(dist, script))).toBe(true);
    expect(existsSync(join(dist, "assets", "app.js"))).toBe(false);
  });

  it("reports a missing creator name to the page", async () => {
    await writeDataDir(join(root, "data"), samplePhotos(5), {}, {});
    started = await start();
    expect((await get(`${started.url}/`)).body.toString("utf8")).toContain(`{"creatorNameSet":false}`);
  });

  it("serves cached thumbnails without a token, and refuses bad ids, missing files and foreign hosts", async () => {
    const id = md5Bytes("thumb");
    writeFileSync(join(root, ".cache", "thumbs", `${id}.webp`), "webp-bytes");
    started = await start();
    const ok = await get(`${started.url}/thumbs/${id}.webp`);
    expect(ok.status).toBe(200);
    expect(ok.type).toBe("image/webp");
    expect(ok.body.toString()).toBe("webp-bytes");
    expect((await get(`${started.url}/thumbs/${md5Bytes("other")}.webp`)).status).toBe(404);
    expect((await get(`${started.url}/thumbs/not-an-id.webp`)).status).toBe(400);
    expect((await get(`${started.url}/thumbs/${id.toUpperCase()}.webp`)).status).toBe(400);
    expect((await get(`${started.url}/thumbs/..%2F..%2Fdata%2Fconfig.json`)).status).toBe(400);
    expect((await get(`${started.url}/thumbs/${id}.webp`, { host: "evil.example:80" })).status).toBe(403);
    expect((await get(`${started.url}/thumbs/${id}.webp`, { origin: "http://evil.example" })).status).toBe(403);
  });

  it("keeps the API behind the token", async () => {
    started = await start();
    expect((await get(`${started.url}/api/data`)).status).toBe(401);
    expect((await get(`${started.url}/api/data`, { "x-admin-token": TOKEN })).status).toBe(200);
  });

  it("escapes the injected values and picks the platform opener", () => {
    const html = injectPage("<head></head>", 'a"b<c', { creatorNameSet: false });
    expect(html).toContain('content="a&quot;b&lt;c"');
    expect(openerFor("darwin", "http://x").command).toBe("open");
    expect(openerFor("linux", "http://x").command).toBe("xdg-open");
    expect(openerFor("win32", "http://x").command).toBe("cmd");
  });
});
