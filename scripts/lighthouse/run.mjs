// Audits the site with Google Lighthouse against the budgets of docs/performance.md.
// Usage: node scripts/lighthouse/run.mjs [--runs N] [--form mobile|desktop] [--url URL ...]
//   default     builds the site from data/ and audits the wall and one photo page on local servers:
//               gzip and max-age=600 as on GitHub Pages, and a stand-in CDN with generated images of
//               the real sizes (never real AWS, CLAUDE.md rule 8)
//   --url       audits these addresses instead (the live site after a deploy); repeatable
//   --runs N    runs per page and form factor; the median counts (default 3)
// Lighthouse comes through npx at a pinned version, so it is not a dependency of the repo. It needs
// Chrome: the installed one, or CHROME_PATH. Runs go one after the other: parallel runs skew timings.
// Full reports: .cache/lighthouse/*.json (open them in https://googlechrome.github.io/lighthouse/viewer/).
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { gzipSync } from "node:zlib";
import sharp from "sharp";
import { failures, openAudits, summarize } from "./lib.mjs";

const LIGHTHOUSE = "lighthouse@13.9.1";
const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const work = join(root, ".cache/lighthouse");
const dist = join(work, "dist");
// Chrome cannot use its sandbox as root (containers); everywhere else it stays on.
const CHROME_FLAGS = process.getuid?.() === 0 ? "--headless=new --no-sandbox" : "--headless=new";
const BASE = "/gallery/";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8" };

const { values: opts } = parseArgs({
  options: { runs: { type: "string", default: "3" }, form: { type: "string" }, url: { type: "string", multiple: true } },
});
const runs = Number(opts.runs);
if (!Number.isInteger(runs) || runs < 1) throw new Error("--runs must be a positive integer");
if (opts.form !== undefined && !["mobile", "desktop"].includes(opts.form)) throw new Error("--form must be mobile or desktop");
const forms = opts.form ? [opts.form] : ["mobile", "desktop"];

function listen(handler) {
  return new Promise((done, fail) => {
    const server = createServer((req, res) => {
      Promise.resolve(handler(req, res)).catch((error) => {
        console.error(error);
        res.writeHead(500).end();
      });
    });
    server.on("error", fail);
    server.listen(0, "127.0.0.1", () => done({ server, origin: `http://127.0.0.1:${server.address().port}` }));
  });
}

/** Every public photo of data/, by id. */
function loadPhotos() {
  const photos = new Map();
  for (const f of readdirSync(join(root, "data")).filter((n) => /^photos-.*\.json$/.test(n))) {
    for (const p of JSON.parse(readFileSync(join(root, "data", f), "utf8"))) if (!p.hidden) photos.set(p.id, p);
  }
  return photos;
}

/** A photo-like WebP (soft shapes plus grain) of the given size; the same id gives the same image. */
async function fakeImage(id, { width, height }) {
  const [w, h] = [Math.max(4, width >> 4), Math.max(4, height >> 4)];
  const raw = Buffer.alloc(w * h * 3);
  let x = parseInt(id.slice(0, 6), 16) + 1;
  for (let i = 0; i < raw.length; i++) {
    x = (Math.imul(x, 1103515245) + 12345) & 0x7fffffff;
    raw[i] = 60 + ((x >> 16) % 140);
  }
  const grain = { create: { width, height, channels: 3, background: "#808080", noise: { type: "gaussian", mean: 128, sigma: 9 } } };
  return sharp(raw, { raw: { width: w, height: h, channels: 3 } })
    .resize(width, height, { fit: "fill", kernel: "cubic" })
    .composite([{ input: grain, blend: "soft-light" }])
    .webp({ quality: 80 })
    .toBuffer();
}

const images = new Map();
function cdnHandler(photos) {
  return async (req, res) => {
    const m = /^\/(thumb|medium|large)\/([0-9a-f]{32})\.webp$/.exec(req.url);
    const size = m && photos.get(m[2])?.sizes[m[1]];
    if (!size) return void res.writeHead(404).end();
    if (!images.has(req.url)) images.set(req.url, fakeImage(m[2], size));
    const body = await images.get(req.url);
    res.writeHead(200, { "content-type": "image/webp", "content-length": body.length, "cache-control": "public, max-age=31536000, immutable" }).end(body);
  };
}

function siteHandler(req, res) {
  const path = decodeURIComponent(req.url.split("?")[0]);
  let file = path.startsWith(BASE) ? resolve(dist, path.slice(BASE.length)) : "";
  if (file !== dist && !file.startsWith(dist + sep)) file = "";
  if (file && existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
  const found = file !== "" && existsSync(file);
  const body = gzipSync(readFileSync(found ? file : join(dist, "404.html")));
  res.writeHead(found ? 200 : 404, {
    "content-type": TYPES[extname(found ? file : ".html")] ?? (found ? "application/octet-stream" : TYPES[".html"]),
    "content-encoding": "gzip",
    "content-length": body.length,
    "cache-control": "max-age=600",
  }).end(body);
}

// The servers live in this process, so children must run asynchronously.
function run(command, args, options = {}) {
  return new Promise((done, fail) => {
    const child = spawn(command, args, { cwd: root, stdio: ["ignore", "pipe", "pipe"], ...options });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    child.on("error", fail);
    child.on("close", (code) => (code === 0 ? done(out) : fail(new Error(`${command} ${args[0]} failed (${code}):\n${out.slice(-2000)}`))));
  });
}

async function localTargets() {
  const photos = loadPhotos();
  const cdn = await listen(cdnHandler(photos));
  const site = await listen(siteHandler);
  await run("npm", ["run", "build", "-w", "@gallery/site", "--", "--outDir", dist], {
    env: { ...process.env, VITE_BASE_PATH: BASE, VITE_CDN_BASE_URL: cdn.origin, VITE_SITE_URL: site.origin },
  });
  // The newest dated photo without a location: map tiles come from another server and would add noise.
  const photo = [...photos.values()].filter((p) => p.dateSource !== "file" && !p.geo && !p.geoOverride).sort((a, b) => (a.takenAt < b.takenAt ? 1 : -1))[0];
  const targets = [{ name: "wall", url: `${site.origin}${BASE}` }];
  if (photo) targets.push({ name: "photo", url: `${site.origin}${BASE}photo/${photo.id}/` });
  // Generate the images before timing starts.
  const first = [...photos.values()].filter((p) => p.dateSource !== "file").sort((a, b) => (a.takenAt < b.takenAt ? 1 : -1)).slice(0, 60);
  for (const p of first) for (const size of ["thumb", "medium"]) await (await fetch(`${cdn.origin}/${size}/${p.id}.webp`)).arrayBuffer();
  if (photo) for (const size of ["thumb", "large"]) await (await fetch(`${cdn.origin}/${size}/${photo.id}.webp`)).arrayBuffer();
  return { targets, close: () => [cdn, site].forEach(({ server }) => { server.closeAllConnections(); server.close(); }) };
}

rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });
const { targets, close } = opts.url ? { targets: opts.url.map((url, i) => ({ name: `url${i + 1}`, url })), close: () => {} } : await localTargets();
let failed = false;
try {
  console.log("page   form     perf a11y best seo |  FCP ms  LCP ms  TBT ms    CLS     KB");
  for (const { name, url } of targets) {
    for (const form of forms) {
      const reports = [];
      for (let i = 1; i <= runs; i++) {
        const file = join(work, `${name}-${form}-${i}.json`);
        const args = ["--yes", LIGHTHOUSE, url, "--output=json", `--output-path=${file}`, "--quiet", `--chrome-flags=${CHROME_FLAGS}`];
        if (form === "desktop") args.push("--preset=desktop");
        await run("npx", args);
        reports.push(JSON.parse(readFileSync(file, "utf8")));
      }
      const summary = summarize(reports);
      const { scores: s, metrics: m } = summary;
      const cells = [s.performance, s.accessibility, s["best-practices"], s.seo].map((v) => String(v).padStart(4)).join(" ");
      const times = [m.fcp, m.lcp, m.tbt].map((v) => String(Math.round(v)).padStart(7)).join(" ");
      console.log(`${name.padEnd(6)} ${form.padEnd(8)} ${cells} | ${times} ${m.cls.toFixed(3).padStart(6)} ${String(Math.round(m.bytes / 1024)).padStart(6)}`);
      const broken = failures(summary, form);
      if (broken.length > 0) {
        failed = true;
        console.log(`  FAIL ${broken.join("; ")}`);
      }
      console.log(`  open: ${openAudits(reports[0]).join(", ") || "none"}`);
    }
  }
} finally {
  close();
}
console.log(failed ? "lighthouse: FAIL (budgets in docs/performance.md)" : "lighthouse: PASS");
process.exitCode = failed ? 1 : 0;
