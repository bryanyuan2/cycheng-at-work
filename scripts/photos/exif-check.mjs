#!/usr/bin/env node
// EXIF check: sample public photos, read their originals in <source>
// with exiftool (independent of the upload's own EXIF reader) and compare with the records.
//
//   node scripts/photos/exif-check.mjs <source> [--sample 50] [--seed 1] [--since <ISO time>]
//
// --since samples only photos uploaded at or after that time (a fresh batch); photos whose original
// is not in <source> are skipped then (they came from another folder).
// Sampling is spread over years (round robin) and repeatable with --seed. Places are compared at
// 3 decimals and printed only as match/mismatch/none, never as coordinates. Prints the markdown rows
// of the record table (W5 exif-comparison.md) and a final count; exit 1 on any mismatch.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { parseArgs, readPhotos, run, say, setSource, yearKeyOf } from "./lib.mjs";

const opts = parseArgs(process.argv.slice(2), ["sample", "seed", "since"]);
if (opts._.length !== 1) {
  console.error("usage: node scripts/photos/exif-check.mjs <source> [--sample 50] [--seed 1] [--since <ISO time>]");
  process.exit(2);
}
const source = setSource(opts._[0]);
const want = Number(opts.sample ?? 50);
let seed = Number(opts.seed ?? 1);
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);

// Round robin over years, shuffled within each year.
const byYear = new Map();
for (const p of readPhotos().filter((p) => !p.hidden && (!opts.since || (p.uploadedAt >= opts.since && existsSync(join(source, p.original.name)))))) byYear.set(yearKeyOf(p), [...(byYear.get(yearKeyOf(p)) ?? []), p]);
for (const list of byYear.values()) list.sort(() => rand() - 0.5);
const sample = [];
while (sample.length < want && [...byYear.values()].some((l) => l.length)) {
  for (const list of byYear.values()) if (list.length && sample.length < want) sample.push(list.shift());
}

const rows = JSON.parse(run("exiftool", ["-json", "-n", "-q", "-q", "-DateTimeOriginal", "-OffsetTimeOriginal", "-OffsetTime", "-CreateDate", "-FocalLength",
  "-FocalLengthIn35mmFormat", "-FNumber", "-ExposureTime", "-ISO", "-ExposureCompensation", "-GPSLatitude", "-GPSLongitude",
  ...sample.map((p) => join(source, p.original.name))], { allowFail: true }) || "[]");
const byFile = new Map(rows.map((r) => [r.SourceFile, r]));

const round = (v, d) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : undefined);
const pos = (v, d) => (round(v, d) > 0 ? round(v, d) : undefined);
const same = (a, b) => (a === undefined && b === undefined) || (a !== undefined && b !== undefined && Math.abs(a - b) < 1e-9);
const exifDate = (s) => (typeof s === "string" && /^\d{4}:\d\d:\d\d \d\d:\d\d:\d\d/.test(s) && !s.startsWith("0000") ? `${s.slice(0, 4)}-${s.slice(5, 7)}-${s.slice(8, 10)}T${s.slice(11, 19)}` : undefined);
const shutter = (t) => (t === undefined ? "-" : t >= 1 ? `${t} s` : `1/${Math.round(1 / t)} s`);

say("| # | Photo id | Date | Place | Focal (35 mm) | Aperture | Shutter | ISO | Bias | Match |");
say("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |");
let mismatches = 0;
sample.forEach((p, i) => {
  const r = byFile.get(join(source, p.original.name));
  if (!r) {
    mismatches++;
    say(`| ${i + 1} | ${p.id} | original not found in <source> | | | | | | | no |`);
    return;
  }
  const e = p.exif ?? {};
  // DateTimeOriginal keeps its offset (OffsetTimeOriginal, else OffsetTime); CreateDate is local time.
  const off = [r.OffsetTimeOriginal, r.OffsetTime].find((o) => typeof o === "string" && /^(Z|[+-]\d\d:\d\d)$/.test(o)) ?? "";
  const original = exifDate(r.DateTimeOriginal);
  const date = original ? original + off : exifDate(r.CreateDate);
  const dateOk = date ? p.dateSource === "exif" && p.takenAt === date : p.dateSource === "file";
  const gps = typeof r.GPSLatitude === "number" && typeof r.GPSLongitude === "number";
  const placeOk = gps ? !!p.geo && same(p.geo.lat, round(r.GPSLatitude, 3)) && same(p.geo.lng, round(r.GPSLongitude, 3)) : !p.geo;
  const fields = [
    [same(e.focalLength, pos(r.FocalLength, 1)) && same(e.focalLength35, pos(r.FocalLengthIn35mmFormat, 0)), e.focalLength ? `${e.focalLength} mm${e.focalLength35 ? ` (${e.focalLength35})` : ""}` : "-"],
    [same(e.fNumber, pos(r.FNumber, 1)), e.fNumber ? `f/${e.fNumber}` : "-"],
    [same(e.exposureTime, typeof r.ExposureTime === "number" && r.ExposureTime > 0 ? r.ExposureTime : undefined), shutter(e.exposureTime)],
    [same(e.iso, pos(r.ISO, 0)), e.iso ?? "-"],
    [same(e.exposureBias, round(r.ExposureCompensation, 2)), e.exposureBias ? `${e.exposureBias > 0 ? "+" : ""}${e.exposureBias}` : "-"],
  ];
  const ok = dateOk && placeOk && fields.every((f) => f[0]);
  if (!ok) mismatches++;
  const mark = (good, text) => (good ? String(text) : `**${text} (differs)**`);
  say(`| ${i + 1} | ${p.id} | ${mark(dateOk, date ? p.takenAt.replace("T", " ") : `none (file time)`)} | ${mark(placeOk, gps ? "match" : "none")} | ${fields.map(([good, text]) => mark(good, text)).join(" | ")} | ${ok ? "yes" : "no"} |`);
});
say("");
say(`sampled ${sample.length} over ${byYear.size} years; mismatches: ${mismatches}`);
process.exitCode = mismatches ? 1 : 0;
