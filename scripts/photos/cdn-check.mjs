#!/usr/bin/env node
// CDN and bucket access checks for one photo, printed as a redacted table.
//
//   node scripts/photos/cdn-check.mjs [--id <photo id> | --since <ISO time>]
//
// Without --id it picks a public, downloadable photo, preferring one with GPS and camera EXIF;
// --since limits the pick to photos uploaded at or after that time (a fresh batch).
// AC-6.1  original: 403 through the CDN and direct S3
// AC-6.2  thumb/medium/large: 200, image/webp, cache-control public, max-age=31536000, immutable
// AC-6.6  direct S3: resized, download copy (if the photo has one) and original all 403
// AC-6.5/AC-8.26  a non-downloadable photo's download URL: 403 or 404
// NFR     resized images carry no EXIF, GPS, XMP or IPTC group (exiftool)
// Download copy: 200 with content-disposition attachment; MD5 equals the photo id.
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { die, env, parseArgs, pass, probe, readPhotos, run, s3Url, say } from "./lib.mjs";

const opts = parseArgs(process.argv.slice(2), ["id", "since"]);
if (!env.cdn || !env.bucket || !env.region) die("set VITE_CDN_BASE_URL, GALLERY_S3_BUCKET and AWS_REGION in .env");
const photos = readPhotos();
const pool = photos.filter((p) => !opts.since || p.uploadedAt >= opts.since);
const photo = opts.id
  ? photos.find((p) => p.id === opts.id)
  : (pool.find((p) => !p.hidden && p.downloadable && p.geo && p.exif?.camera) ?? pool.find((p) => !p.hidden && p.downloadable));
if (!photo) die("no matching photo");
const key = photo.original.key;
const dlKey = key.replace(/^originals\//, "downloads/");
const CDN = env.cdn;
const S3 = s3Url();
const rows = [];
const check = (name, ok, detail) => rows.push([name, ok, detail]);

say(`photo ${photo.id} (downloadable: ${photo.downloadable}, hidden: ${photo.hidden}, geo: ${photo.geo ? "yes" : "no"}, camera: ${photo.exif?.camera ? "yes" : "no"})`);

const oc = await probe(`${CDN}/${key}`);
const os = await probe(`${S3}/${key}`);
check("AC-6.1 original via CDN", oc.status === 403, oc.status);
check("AC-6.1 original via S3", os.status === 403, os.status);

const tmp = mkdtempSync(join(tmpdir(), "photos-cdn-"));
for (const size of ["thumb", "medium", "large"]) {
  const url = `${CDN}/${size}/${photo.id}.webp`;
  const res = await fetch(url);
  const body = Buffer.from(await res.arrayBuffer());
  const cc = res.headers.get("cache-control");
  check(`AC-6.2 ${size} via CDN`, res.status === 200 && res.headers.get("content-type") === "image/webp" && cc === "public, max-age=31536000, immutable", `${res.status}, ${res.headers.get("content-type")}, ${cc}`);
  const file = join(tmp, `${size}.webp`);
  writeFileSync(file, body);
  const groups = run("exiftool", ["-a", "-G1", "-s", file]).split("\n").filter((l) => l && !/^\[(ExifTool|System|File|RIFF|Composite)\]/.test(l));
  check(`no EXIF in ${size} (${body.length} bytes)`, groups.length === 0, groups.length ? groups.slice(0, 3).join("; ") : "empty");
  const direct = await probe(`${S3}/${size}/${photo.id}.webp`);
  check(`AC-6.6 ${size} via S3`, direct.status === 403, direct.status);
}
rmSync(tmp, { recursive: true });

const dc = await fetch(`${CDN}/${dlKey}`);
const dcBody = Buffer.from(await dc.arrayBuffer());
if (photo.downloadable && !photo.hidden) {
  const md5 = createHash("md5").update(dcBody).digest("hex");
  const cd = dc.headers.get("content-disposition") ?? "";
  check("download copy via CDN", dc.status === 200 && cd.startsWith("attachment") && cd.includes(`filename="${photo.original.name}"`), `${dc.status}, ${cd ? "attachment with original.name" : "no content-disposition"}`);
  check("download copy MD5 = photo id", md5 === photo.id, md5 === photo.id ? "equal" : "differs");
  const ds = await probe(`${S3}/${dlKey}`);
  check("AC-6.6 download copy via S3", ds.status === 403, ds.status);
} else {
  check("AC-6.5/AC-8.26 download URL of a non-downloadable photo", dc.status === 403 || dc.status === 404, dc.status);
}

const root = await probe(`${CDN}/`);
const list = await probe(`${S3}/?list-type=2`);
check("CDN root", root.status === 403 || root.status === 404, root.status);
check("S3 listing", list.status === 403, list.status);

say("");
say("| Check | Result | Detail |");
say("| --- | --- | --- |");
for (const [name, ok, detail] of rows) say(`| ${name} | ${pass(ok)} | ${detail} |`);
process.exitCode = rows.every((r) => r[1]) ? 0 : 1;
