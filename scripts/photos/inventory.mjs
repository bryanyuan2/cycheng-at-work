#!/usr/bin/env node
// Source inventory: what an upload of <source> will meet, in a few lines.
//
//   node scripts/photos/inventory.mjs <source> [--exif] [--md5]
//
// Always: files per extension, supported count, total size.
// --exif: one exiftool pass over the folder; counts with GPS, without a date taken, without a
//         camera, under 2048 px on the long side, over 8 MB.
// --md5:  hashes every supported file; byte-identical groups inside <source>, and how many are
//         already `done` in data/ledger.jsonl (the upload will skip those as duplicates).
// Output is redacted (<source>, ~); no file names are printed unless --list is given.
import { createHash } from "node:crypto";
import { createReadStream, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { countBy, parseArgs, readLedger, run, say, setSource } from "./lib.mjs";

const SUPPORTED = new Set(["jpg", "jpeg", "png", "webp", "tif", "tiff", "heic", "heif"]);
const opts = parseArgs(process.argv.slice(2));
if (opts._.length !== 1) {
  console.error("usage: node scripts/photos/inventory.mjs <source> [--exif] [--md5] [--list]");
  process.exit(2);
}
const source = setSource(opts._[0]);

const files = readdirSync(source, { recursive: true, withFileTypes: true })
  .filter((d) => d.isFile() && !d.name.startsWith("."))
  .map((d) => {
    const path = join(d.parentPath, d.name);
    const ext = d.name.includes(".") ? d.name.split(".").pop().toLowerCase() : "(none)";
    return { path, name: d.name, ext, bytes: statSync(path).size };
  });
const supported = files.filter((f) => SUPPORTED.has(f.ext));
const gb = (b) => `${(b / 1e9).toFixed(2)} GB`;

say("## Source inventory");
say(`files: ${files.length}  supported: ${supported.length}  unsupported: ${files.length - supported.length}  size: ${gb(files.reduce((s, f) => s + f.bytes, 0))}`);
say(`per extension: ${Object.entries(countBy(files, (f) => f.ext)).sort((a, b) => b[1] - a[1]).map(([e, n]) => `${e} ${n}`).join(", ")}`);
if (opts.list) for (const f of files.filter((f) => !SUPPORTED.has(f.ext))) say(`  unsupported: <source>/${f.name}`);

if (opts.exif) {
  const out = run("exiftool", ["-json", "-n", "-fast2", "-r", "-q", "-q", "-ext", "*", "--ext", "gif",
    "-GPSLatitude", "-DateTimeOriginal", "-CreateDate", "-Make", "-Model", "-ImageWidth", "-ImageHeight", source], { allowFail: true });
  const rows = JSON.parse(out || "[]");
  const bySize = new Map(files.map((f) => [f.path, f.bytes]));
  const n = (pred) => rows.filter(pred).length;
  say("");
  say(`## EXIF (exiftool read ${rows.length} files)`);
  say(`with GPS: ${n((r) => typeof r.GPSLatitude === "number")}`);
  say(`no DateTimeOriginal/CreateDate: ${n((r) => !r.DateTimeOriginal && !r.CreateDate)}`);
  say(`no camera (Make/Model): ${n((r) => !r.Make && !r.Model)}`);
  say(`long side under 2048 px: ${n((r) => Math.max(r.ImageWidth ?? 0, r.ImageHeight ?? 0) < 2048)}`);
  say(`over 8 MB: ${n((r) => (bySize.get(r.SourceFile) ?? 0) > 8 * 1024 * 1024)}`);
}

if (opts.md5) {
  const md5 = (path) => new Promise((ok, fail) => {
    const h = createHash("md5");
    createReadStream(path).on("data", (c) => h.update(c)).on("end", () => ok(h.digest("hex"))).on("error", fail);
  });
  const groups = new Map();
  for (const f of supported) {
    const sum = await md5(f.path);
    groups.set(sum, [...(groups.get(sum) ?? []), f.name]);
  }
  const dupGroups = [...groups.values()].filter((g) => g.length > 1);
  const ledger = readLedger();
  const done = [...groups.keys()].filter((m) => ledger.get(m)?.status === "done").length;
  const failed = [...groups.keys()].filter((m) => ledger.get(m)?.status === "failed").length;
  say("");
  say("## MD5");
  say(`unique supported files: ${groups.size}  byte-identical extra copies: ${supported.length - groups.size} (in ${dupGroups.length} groups)`);
  say(`already done in the ledger: ${done}  failed in the ledger: ${failed}  new: ${groups.size - done - failed}`);
  if (opts.list) for (const g of dupGroups) say(`  same bytes: ${g.map((n) => `<source>/${n}`).join(", ")}`);
}
